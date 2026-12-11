const ACTIVITY_CATEGORIES = ['CREATE', 'READ', 'UPDATE', 'DELETE', 'AUTH'];

const EXACT_METHOD_FALLBACK = {
  GET: { category: 'READ', actionLabel: 'Resource Viewed' },
  HEAD: { category: 'READ', actionLabel: 'Resource Checked' },
  POST: { category: 'CREATE', actionLabel: 'Resource Created' },
  PUT: { category: 'UPDATE', actionLabel: 'Resource Updated' },
  PATCH: { category: 'UPDATE', actionLabel: 'Resource Updated' },
  DELETE: { category: 'DELETE', actionLabel: 'Resource Deleted' },
};

/**
 * Classifies an API request into a CRUD/Auth category (`CREATE`, `READ`, `UPDATE`, `DELETE`, `AUTH`)
 * and a concise human-readable `actionLabel` (e.g. "Task Created", "Task Updated").
 */
function classifyApiActivity(method, rawPath) {
  const m = String(method || 'GET').toUpperCase();
  const cleanPath = String(rawPath || '/')
    .split('?')[0]
    .replace(/\/+$/, '') || '/';

  // Authentication & impersonation events
  if (cleanPath === '/api/auth/login') return { category: 'AUTH', actionLabel: 'User Login' };
  if (cleanPath === '/api/auth/signup') return { category: 'AUTH', actionLabel: 'User Registered' };
  if (cleanPath === '/api/auth/verify-signup-otp') return { category: 'AUTH', actionLabel: 'Signup OTP Verified' };
  if (cleanPath === '/api/auth/resend-signup-otp') return { category: 'AUTH', actionLabel: 'Signup OTP Resent' };
  if (cleanPath === '/api/auth/logout') return { category: 'AUTH', actionLabel: 'User Logout' };
  if (cleanPath === '/api/auth/forgot-password') return { category: 'AUTH', actionLabel: 'Password Reset Requested' };
  if (cleanPath === '/api/auth/reset-password') return { category: 'AUTH', actionLabel: 'Password Reset' };
  if (cleanPath === '/api/auth/change-password') return { category: 'AUTH', actionLabel: 'Password Changed' };
  if (cleanPath === '/api/auth/stop-impersonation') return { category: 'AUTH', actionLabel: 'Exited User View' };
  if (/^\/api\/admin\/users\/[^/]+\/impersonate$/.test(cleanPath)) {
    return { category: 'AUTH', actionLabel: 'Admin Impersonate User' };
  }

  // Attendance & Profile
  if (cleanPath === '/api/auth/clock-in') return { category: 'UPDATE', actionLabel: 'Clocked In' };
  if (cleanPath === '/api/auth/clock-out') return { category: 'UPDATE', actionLabel: 'Clocked Out' };
  if (/^\/api\/admin\/attendance\/users\/[^/]+\/force-clockout$/.test(cleanPath)) {
    return { category: 'UPDATE', actionLabel: 'Force Clocked Out' };
  }
  if (cleanPath === '/api/auth/avatar') {
    return m === 'DELETE'
      ? { category: 'DELETE', actionLabel: 'Avatar Removed' }
      : { category: 'UPDATE', actionLabel: 'Avatar Uploaded' };
  }
  // Energy check-in (asked after clock-in)
  if (cleanPath === '/api/auth/check-in') {
    return m === 'POST'
      ? { category: 'CREATE', actionLabel: 'Energy Check-in Submitted' }
      : { category: 'READ', actionLabel: 'Energy Check-in Viewed' };
  }
  if (cleanPath === '/api/auth/me/delete-otp') {
    return { category: 'AUTH', actionLabel: 'Account Delete OTP Sent' };
  }
  if (cleanPath === '/api/auth/me') {
    if (m === 'DELETE') return { category: 'DELETE', actionLabel: 'Account Deleted' };
    return m === 'PATCH'
      ? { category: 'UPDATE', actionLabel: 'Profile Updated' }
      : { category: 'READ', actionLabel: 'Session Viewed' };
  }

  // Admin management & trash
  if (/^\/api\/admin\/trash\/[^/]+\/[^/]+\/restore$/.test(cleanPath)) {
    return { category: 'UPDATE', actionLabel: 'Item Restored' };
  }
  if (/^\/api\/admin\/trash\/[^/]+\/[^/]+$/.test(cleanPath) && m === 'DELETE') {
    return { category: 'DELETE', actionLabel: 'Item Purged' };
  }
  if (/^\/api\/admin\/users\/[^/]+\/subscription$/.test(cleanPath)) {
    return { category: 'UPDATE', actionLabel: 'Subscription Updated' };
  }
  if (/^\/api\/admin\/users\/[^/]+\/page-access$/.test(cleanPath)) {
    return { category: 'UPDATE', actionLabel: 'Page Access Updated' };
  }
  if (/^\/api\/admin\/users\/[^/]+\/role$/.test(cleanPath)) {
    return { category: 'UPDATE', actionLabel: 'Admin Role Toggled' };
  }
  if (/^\/api\/admin\/users\/[^/]+\/status$/.test(cleanPath)) {
    return { category: 'UPDATE', actionLabel: 'User Status Updated' };
  }
  if (/^\/api\/admin\/users\/[^/]+$/.test(cleanPath) && m === 'DELETE') {
    return { category: 'DELETE', actionLabel: 'User Deleted' };
  }
  if (/^\/api\/admin\/projects\/[^/]+$/.test(cleanPath) && m === 'DELETE') {
    return { category: 'DELETE', actionLabel: 'Project Deleted Forever' };
  }
  if (cleanPath === '/api/admin/notifications') {
    return { category: 'READ', actionLabel: 'Admin Notifications Viewed' };
  }
  if (cleanPath === '/api/admin/notifications/read') {
    return { category: 'READ', actionLabel: 'Admin Notifications Marked Read' };
  }
  if (cleanPath === '/api/admin/attendance/policy' || cleanPath === '/api/dashboard/attendance-policy') {
    return m === 'PUT'
      ? { category: 'UPDATE', actionLabel: 'Attendance Policy Updated' }
      : { category: 'READ', actionLabel: 'Attendance Policy Viewed' };
  }

  // Billing & Razorpay
  if (cleanPath === '/api/subscriptions/create-order' || cleanPath === '/api/create-order') {
    return { category: 'CREATE', actionLabel: 'Payment Order Created' };
  }
  if (cleanPath === '/api/subscriptions/verify-payment' || cleanPath === '/api/verify-payment') {
    return { category: 'UPDATE', actionLabel: 'Payment Verified' };
  }
  if (cleanPath === '/api/subscriptions/cancel') {
    return { category: 'UPDATE', actionLabel: 'Subscription Cancelled' };
  }
  if (cleanPath.startsWith('/api/admin/payments/') && cleanPath.includes('/invoices/')) {
    return { category: 'READ', actionLabel: 'Admin Payment Invoice Downloaded' };
  }
  if (cleanPath.startsWith('/api/subscriptions/invoices')) {
    return { category: 'READ', actionLabel: 'Payment Invoice Downloaded' };
  }
  if (cleanPath === '/api/subscriptions/webhook') {
    return { category: 'UPDATE', actionLabel: 'Razorpay Webhook' };
  }

  // Dashboard insights
  if (cleanPath === '/api/dashboard/workload' && m === 'GET') {
    return { category: 'READ', actionLabel: 'Team Workload Viewed' };
  }
  if (cleanPath === '/api/dashboard/morale' && m === 'GET') {
    return { category: 'READ', actionLabel: 'Team Morale Viewed' };
  }
  if (cleanPath === '/api/dashboard/kudos' && m === 'GET') {
    return { category: 'READ', actionLabel: 'Kudos Recap Viewed' };
  }

  // Kudos
  if (/^\/api\/projects\/[^/]+\/kudos\/[^/]+$/.test(cleanPath) && m === 'DELETE') {
    return { category: 'DELETE', actionLabel: 'Kudos Removed' };
  }
  if (/^\/api\/projects\/[^/]+\/kudos$/.test(cleanPath)) {
    if (m === 'POST') return { category: 'CREATE', actionLabel: 'Kudos Given' };
    if (m === 'GET') return { category: 'READ', actionLabel: 'Kudos Viewed' };
  }

  // Estimate accuracy hints
  if (/^\/api\/projects\/[^/]+\/estimate-insights$/.test(cleanPath) && m === 'GET') {
    return { category: 'READ', actionLabel: 'Estimate Insights Viewed' };
  }

  // Tasks, Comments & Time logs
  if (cleanPath === '/api/projects/my-tasks') {
    return { category: 'READ', actionLabel: 'My Tasks Viewed' };
  }
  if (/^\/api\/projects\/[^/]+\/tasks\/[^/]+\/comments\/[^/]+$/.test(cleanPath)) {
    if (m === 'PATCH') return { category: 'UPDATE', actionLabel: 'Comment Updated' };
    if (m === 'DELETE') return { category: 'DELETE', actionLabel: 'Comment Deleted' };
  }
  if (/^\/api\/projects\/[^/]+\/tasks\/[^/]+\/comments$/.test(cleanPath) && m === 'POST') {
    return { category: 'CREATE', actionLabel: 'Comment Added' };
  }
  if (/^\/api\/projects\/[^/]+\/tasks\/[^/]+\/time-logs$/.test(cleanPath) && m === 'POST') {
    return { category: 'CREATE', actionLabel: 'Time Logged' };
  }
  if (/^\/api\/projects\/[^/]+\/tasks\/[^/]+$/.test(cleanPath)) {
    if (m === 'PATCH') return { category: 'UPDATE', actionLabel: 'Task Updated' };
    if (m === 'DELETE') return { category: 'DELETE', actionLabel: 'Task Deleted' };
    if (m === 'GET') return { category: 'READ', actionLabel: 'Task Viewed' };
  }
  if (/^\/api\/projects\/[^/]+\/tasks$/.test(cleanPath)) {
    if (m === 'POST') return { category: 'CREATE', actionLabel: 'Task Created' };
    if (m === 'GET') return { category: 'READ', actionLabel: 'Tasks Viewed' };
  }

  // Cycles
  if (/^\/api\/projects\/[^/]+\/cycles\/[^/]+\/rollover$/.test(cleanPath) && m === 'POST') {
    return { category: 'UPDATE', actionLabel: 'Cycle Rolled Over' };
  }
  if (/^\/api\/projects\/[^/]+\/cycles(\/[^/]+)?$/.test(cleanPath)) {
    if (m === 'POST') return { category: 'CREATE', actionLabel: 'Cycle Created' };
    if (m === 'PATCH') return { category: 'UPDATE', actionLabel: 'Cycle Updated' };
    if (m === 'DELETE') return { category: 'DELETE', actionLabel: 'Cycle Deleted' };
    if (m === 'GET') return { category: 'READ', actionLabel: 'Cycles Viewed' };
  }

  // Modules
  if (/^\/api\/projects\/[^/]+\/modules(\/[^/]+)?$/.test(cleanPath)) {
    if (m === 'POST') return { category: 'CREATE', actionLabel: 'Module Created' };
    if (m === 'PATCH') return { category: 'UPDATE', actionLabel: 'Module Updated' };
    if (m === 'DELETE') return { category: 'DELETE', actionLabel: 'Module Deleted' };
    if (m === 'GET') return { category: 'READ', actionLabel: 'Modules Viewed' };
  }

  // Docs
  if (/^\/api\/projects\/[^/]+\/docs(\/[^/]+)?$/.test(cleanPath)) {
    if (m === 'POST') return { category: 'CREATE', actionLabel: 'Doc Created' };
    if (m === 'PATCH') return { category: 'UPDATE', actionLabel: 'Doc Updated' };
    if (m === 'DELETE') return { category: 'DELETE', actionLabel: 'Doc Deleted' };
    if (m === 'GET') return { category: 'READ', actionLabel: 'Docs Viewed' };
  }

  // Intake Tickets
  if (/^\/api\/projects\/[^/]+\/intake\/[^/]+\/convert$/.test(cleanPath) && m === 'POST') {
    return { category: 'UPDATE', actionLabel: 'Ticket Converted' };
  }
  if (/^\/api\/intake\/status\/[^/]+$/.test(cleanPath) && m === 'GET') {
    return { category: 'READ', actionLabel: 'Client Ticket Status Viewed' };
  }
  if (/^\/api\/intake\/[^/]+$/.test(cleanPath) && m === 'POST') {
    return { category: 'CREATE', actionLabel: 'Intake Ticket Submitted' };
  }
  if (/^\/api\/projects\/[^/]+\/intake(\/[^/]+)?$/.test(cleanPath)) {
    if (m === 'POST') return { category: 'CREATE', actionLabel: 'Ticket Created' };
    if (m === 'PATCH') return { category: 'UPDATE', actionLabel: 'Ticket Updated' };
    if (m === 'DELETE') return { category: 'DELETE', actionLabel: 'Ticket Deleted' };
    if (m === 'GET') return { category: 'READ', actionLabel: 'Tickets Viewed' };
  }

  // Invitations, Members & Tags
  if (/^\/api\/projects\/invitations\/[^/]+\/accept$/.test(cleanPath) && m === 'POST') {
    return { category: 'UPDATE', actionLabel: 'Invitation Accepted' };
  }
  if (/^\/api\/projects\/invitations\/[^/]+\/decline$/.test(cleanPath) && m === 'POST') {
    return { category: 'UPDATE', actionLabel: 'Invitation Declined' };
  }
  if (/^\/api\/projects\/invitations\/[^/]+\/resend$/.test(cleanPath) && m === 'POST') {
    return { category: 'UPDATE', actionLabel: 'Invitation Resent' };
  }
  if (/^\/api\/projects\/invitations\/[^/]+$/.test(cleanPath) && m === 'DELETE') {
    return { category: 'DELETE', actionLabel: 'Invitation Revoked' };
  }
  if (/^\/api\/projects\/[^/]+\/members(\/[^/]+)?$/.test(cleanPath)) {
    if (m === 'POST') return { category: 'CREATE', actionLabel: 'Member Invited / Added' };
    if (m === 'PATCH') return { category: 'UPDATE', actionLabel: 'Member Role Updated' };
    if (m === 'DELETE') return { category: 'DELETE', actionLabel: 'Member Removed' };
  }
  if (/^\/api\/projects\/[^/]+\/tags(\/[^/]+)?$/.test(cleanPath)) {
    if (m === 'POST') return { category: 'CREATE', actionLabel: 'Tag Added' };
    if (m === 'DELETE') return { category: 'DELETE', actionLabel: 'Tag Deleted' };
    if (m === 'GET') return { category: 'READ', actionLabel: 'Tags Viewed' };
  }

  // Projects
  if (/^\/api\/projects(\/[^/]+)?$/.test(cleanPath)) {
    if (m === 'POST') return { category: 'CREATE', actionLabel: 'Project Created' };
    if (m === 'PATCH') return { category: 'UPDATE', actionLabel: 'Project Updated' };
    if (m === 'DELETE') return { category: 'DELETE', actionLabel: 'Project Deleted' };
    if (m === 'GET') return { category: 'READ', actionLabel: 'Projects Viewed' };
  }

  // Meetings
  if (/^\/api\/meetings(\/[^/]+)?$/.test(cleanPath)) {
    if (m === 'POST') return { category: 'CREATE', actionLabel: 'Meeting Created' };
    if (m === 'PATCH') return { category: 'UPDATE', actionLabel: 'Meeting Updated' };
    if (m === 'DELETE') return { category: 'DELETE', actionLabel: 'Meeting Deleted' };
    if (m === 'GET') return { category: 'READ', actionLabel: 'Meetings Viewed' };
  }

  // Notifications
  if (cleanPath === '/api/notifications/focus') {
    if (m === 'POST') return { category: 'UPDATE', actionLabel: 'Focus Mode Started' };
    if (m === 'DELETE') return { category: 'UPDATE', actionLabel: 'Focus Mode Ended' };
  }
  if (cleanPath === '/api/notifications/read' && (m === 'PUT' || m === 'PATCH')) {
    return { category: 'UPDATE', actionLabel: 'Notifications Read' };
  }
  if (cleanPath === '/api/notifications' && m === 'GET') {
    return { category: 'READ', actionLabel: 'Notifications Viewed' };
  }

  return EXACT_METHOD_FALLBACK[m] || { category: 'READ', actionLabel: 'API Request' };
}

module.exports = {
  ACTIVITY_CATEGORIES,
  classifyApiActivity,
};
