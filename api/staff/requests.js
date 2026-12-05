import { admin, setup, body, fail, sameOrigin } from '../../server/http.js';
import { resolveStaffMember, staffEnabled, staffUuidPattern } from '../../server/staff-auth.js';

const statuses = new Set(['new', 'in_progress', 'completed', 'all']);
const priorities = new Set(['low', 'normal', 'high', 'urgent']);
const ticketTypes = new Set(['all', 'callback', 'service_request']);

export function createHandler({ getDb = admin, isEnabled = staffEnabled, resolveStaff = resolveStaffMember } = {}) {
  return async function handler(req, res) {
    setup(res);
    if (!isEnabled()) return fail(res, 503, 'service_unavailable');
    if (!['GET', 'PATCH', 'POST'].includes(req.method)) {
      res.setHeader('Allow', 'GET, PATCH, POST');
      return fail(res, 405, 'method_not_allowed');
    }
    if (req.method !== 'GET' && !sameOrigin(req)) return fail(res, 403, 'invalid_origin');

    try {
      const db = getDb();
      const staff = await resolveStaff(req, db);
      if (!staff) return fail(res, 401, 'staff_authentication_required');

      if (req.method === 'GET') {
        const query = req.query || {};
        const requestedStatus = typeof query.status === 'string' ? query.status : 'new';
        const requestedType = typeof query.type === 'string' ? query.type : 'all';
        const requestedAssignment = typeof query.assigned === 'string' ? query.assigned : 'all';
        if (!statuses.has(requestedStatus) || !ticketTypes.has(requestedType) ||
            !['all', 'mine'].includes(requestedAssignment)) return fail(res, 400, 'invalid_filter');

        let ticketQuery = db.from('support_tickets')
          .select('id,ticket_type,request_type,customer_name,phone_e164,source_route,policy_number,carrier_slug,loan_number,preferred_callback_window,customer_message,language,payload,context_snapshot,status,priority,assigned_staff_id,last_updated_by,created_at,updated_at');
        if (requestedStatus !== 'all') ticketQuery = ticketQuery.eq('status', requestedStatus);
        if (requestedType !== 'all') ticketQuery = ticketQuery.eq('ticket_type', requestedType);
        if (requestedAssignment === 'mine') ticketQuery = ticketQuery.eq('assigned_staff_id', staff.id);
        const { data: tickets, error: ticketError } = await ticketQuery
          .order('created_at', { ascending: false })
          .limit(200);
        if (ticketError || !Array.isArray(tickets)) throw ticketError || new Error('ticket list unavailable');

        const [activeStaffResult, allStaffResult] = await Promise.all([
          db.from('staff_members').select('id,display_name,role').eq('is_active', true).order('display_name'),
          db.from('staff_members').select('id,display_name'),
        ]);
        if (activeStaffResult.error || allStaffResult.error) throw activeStaffResult.error || allStaffResult.error;

        const ticketIds = tickets.map((ticket) => ticket.id).filter((id) => staffUuidPattern.test(id || ''));
        let notes = [];
        let events = [];
        if (ticketIds.length) {
          const [noteResult, eventResult] = await Promise.all([
            db.from('support_ticket_notes').select('id,ticket_id,staff_member_id,body,created_at')
              .in('ticket_id', ticketIds).order('created_at', { ascending: true }).limit(1000),
            db.from('support_ticket_events').select('id,ticket_id,staff_member_id,event_type,from_status,to_status,details,created_at')
              .in('ticket_id', ticketIds).order('created_at', { ascending: false }).limit(1000),
          ]);
          if (noteResult.error || eventResult.error) throw noteResult.error || eventResult.error;
          notes = Array.isArray(noteResult.data) ? noteResult.data : [];
          events = Array.isArray(eventResult.data) ? eventResult.data : [];
        }

        const staffNames = new Map((allStaffResult.data || []).map((member) => [member.id, member.display_name]));
        return res.status(200).json({
          ok: true,
          currentStaff: { id: staff.id, displayName: staff.display_name, role: staff.role },
          staffMembers: (activeStaffResult.data || []).map((member) => ({ id: member.id, displayName: member.display_name, role: member.role })),
          tickets,
          notes: notes.map((note) => ({ ...note, staffName: staffNames.get(note.staff_member_id) || 'Former staff member' })),
          events: events.map((event) => ({ ...event, staffName: event.staff_member_id ? staffNames.get(event.staff_member_id) || 'Former staff member' : null })),
        });
      }

      const input = body(req);
      if (typeof input.id !== 'string' || !staffUuidPattern.test(input.id)) return fail(res, 400, 'invalid_ticket');

      if (req.method === 'PATCH') {
        if (!statuses.has(input.status) || input.status === 'all' || !priorities.has(input.priority)) {
          return fail(res, 400, 'invalid_ticket');
        }
        const assignedStaffId = input.assigned_staff_id === '' || input.assigned_staff_id === null
          ? null
          : input.assigned_staff_id;
        if (assignedStaffId !== null && (typeof assignedStaffId !== 'string' || !staffUuidPattern.test(assignedStaffId))) {
          return fail(res, 400, 'invalid_ticket');
        }
        const { data, error } = await db.rpc('portal_staff_update_ticket', {
          p_ticket: input.id,
          p_status: input.status,
          p_priority: input.priority,
          p_assigned_staff: assignedStaffId,
          p_actor: staff.id,
        });
        if (error) throw error;
        if (typeof data !== 'string' || data.toLowerCase() !== input.id.toLowerCase()) return fail(res, 409, 'invalid_transition');
        return res.status(200).json({ ok: true });
      }

      if (typeof input.note !== 'string' || !input.note.trim() || input.note.length > 2000) {
        return fail(res, 400, 'invalid_note');
      }
      const { data, error } = await db.rpc('portal_staff_add_ticket_note', {
        p_ticket: input.id,
        p_note: input.note.trim(),
        p_actor: staff.id,
      });
      if (error) throw error;
      if (data === null || data === undefined) return fail(res, 409, 'note_unavailable');
      return res.status(201).json({ ok: true });
    } catch {
      return fail(res, 503, 'service_unavailable');
    }
  };
}

export default createHandler();
