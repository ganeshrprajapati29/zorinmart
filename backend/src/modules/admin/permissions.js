/**
 * Admin permission catalogue and system roles (RBAC). Permissions are checked on every admin
 * endpoint server-side; the admin UI only uses them to hide what a role cannot do.
 */
export const PERMISSIONS = {
  'dashboard.view': 'View dashboard and KPIs',
  'users.view': 'View users and buyers',
  'users.manage': 'Create, edit, deactivate and suspend users',
  'sellers.view': 'View sellers and applications',
  'sellers.verify': 'Approve / reject seller verification',
  'sellers.manage': 'Create, suspend and edit sellers',
  'catalog.view': 'View products, categories and brands',
  'catalog.moderate': 'Approve / reject products',
  'catalog.manage': 'Create and edit products, categories and brands',
  'leads.view': 'View requirements and enquiries',
  'leads.moderate': 'Create, edit, delete and moderate requirements and enquiries',
  'quotations.manage': 'Create, edit and delete quotation records',
  'orders.manage': 'Create, edit and delete order records',
  'payments.manage': 'Review manual payments, approve plan activation and manage payment records',
  'refunds.manage': 'Create, edit and delete refund bookkeeping records',
  'subscriptions.manage': 'Assign, renew and cancel member plans and lead access',
  'network.manage': 'Manage dealer network records',
  'promotions.manage': 'Manage promotion bookings',
  'disputes.manage': 'Manage disputes and resolutions',
  'logistics.view': 'View truck booking requests',
  'logistics.manage': 'Quote and update truck bookings',
  'loans.view': 'View EV loan referrals',
  'loans.manage': 'Update EV loan referrals',
  'support.view': 'View contact and support requests',
  'support.manage': 'Update support requests',
  'plans.view': 'View subscription plans',
  'plans.manage': 'Create and edit subscription plans',
  'cms.manage': 'Edit homepage, pages, FAQs and site settings',
  'banners.manage': 'Create and publish banners',
  'media.manage': 'Upload and manage media',
  'mobile.manage': 'Mobile app control centre and feature flags',
  'notifications.send': 'Send push broadcasts',
  'reports.view': 'View reports',
  'reports.export': 'Export data (CSV)',
  'staff.manage': 'Invite staff and assign roles',
  'roles.manage': 'Edit roles and permissions',
  'audit.view': 'View audit logs',
  'settings.manage': 'System, security and policy settings',
  'system.view': 'View system health',
};

export const ALL_PERMISSIONS = Object.keys(PERMISSIONS);

const view = ['dashboard.view'];
const recordPermissions = {
  operations_admin: ['quotations.manage', 'orders.manage', 'network.manage', 'disputes.manage'],
  finance_admin: ['payments.manage', 'refunds.manage', 'subscriptions.manage'],
  marketing_admin: ['promotions.manage'],
};

/** System roles (cannot be deleted; super_admin always has every permission). */
export const SYSTEM_ROLES = [
  { key: 'super_admin', name: 'Super admin', description: 'Full control, including staff, roles and security.', permissions: ALL_PERMISSIONS },
  {
    key: 'operations_admin',
    name: 'Operations admin',
    description: 'Day-to-day marketplace operations.',
    permissions: [...view, 'users.view', 'users.manage', 'sellers.view', 'sellers.verify', 'sellers.manage', 'catalog.view', 'catalog.moderate', 'catalog.manage', 'leads.view', 'leads.moderate', 'logistics.view', 'logistics.manage', 'loans.view', 'loans.manage', 'support.view', 'support.manage', 'plans.view', 'reports.view', 'notifications.send', 'system.view'],
  },
  { key: 'seller_verification_admin', name: 'Seller verification', description: 'Reviews GST/KYC and seller applications.', permissions: [...view, 'sellers.view', 'sellers.verify', 'catalog.view'] },
  { key: 'catalog_manager', name: 'Catalog manager', description: 'Products, categories, brands and moderation.', permissions: [...view, 'sellers.view', 'catalog.view', 'catalog.moderate', 'catalog.manage', 'media.manage'] },
  { key: 'finance_admin', name: 'Finance admin', description: 'Plans, loan referrals and finance reports.', permissions: [...view, 'plans.view', 'plans.manage', 'loans.view', 'loans.manage', 'reports.view', 'reports.export'] },
  { key: 'support_agent', name: 'Support agent', description: 'Handles customer requests. No exports or staff access.', permissions: [...view, 'users.view', 'sellers.view', 'catalog.view', 'leads.view', 'support.view', 'support.manage', 'logistics.view', 'loans.view'] },
  { key: 'marketing_admin', name: 'Marketing admin', description: 'Homepage, banners, app content and push campaigns.', permissions: [...view, 'cms.manage', 'banners.manage', 'media.manage', 'mobile.manage', 'notifications.send', 'catalog.view', 'reports.view'] },
  { key: 'logistics_admin', name: 'Logistics admin', description: 'Truck booking operations.', permissions: [...view, 'logistics.view', 'logistics.manage', 'support.view'] },
  { key: 'service_admin', name: 'Service admin', description: 'Loans and business-service referrals.', permissions: [...view, 'loans.view', 'loans.manage', 'support.view', 'support.manage'] },
  { key: 'auditor', name: 'Auditor (read-only)', description: 'Read-only access including audit logs.', permissions: [...view, 'users.view', 'sellers.view', 'catalog.view', 'leads.view', 'logistics.view', 'loans.view', 'support.view', 'plans.view', 'reports.view', 'audit.view', 'system.view'] },
].map((role) => ({ ...role, permissions: [...role.permissions, ...(recordPermissions[role.key] || [])] }));
