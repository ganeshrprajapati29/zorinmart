/* eslint-disable react-refresh/only-export-components -- route configuration module */
import { lazy } from 'react';
import { Navigate } from 'react-router-dom';
import { RouteError } from '@/pages/errors/Errors';

const L = (loader, name) => lazy(() => loader().then((m) => ({ default: m[name] })));
const auth = () => import('@/admin/auth/AdminAuthPages');
const layout = () => import('@/admin/layout/AdminLayout');
const ops = () => import('@/admin/pages/OpsPages');
const content = () => import('@/admin/pages/ContentPages');
const sys = () => import('@/admin/pages/AdminSystemPages');
const legacy = () => import('@/pages/admin/AdminPages');
const vendors = () => import('@/admin/pages/VendorPages');
const formOptions = () => import('@/admin/pages/FormOptionsPage');
const branding = () => import('@/admin/pages/BrandingPage');
const operations = () => import('@/admin/pages/OperationsRecordsPage');
const leads = () => import('@/admin/pages/LeadsPage');
const fbLeads = () => import('@/admin/pages/FacebookLeadsPage');
const trucksPage = () => import('@/admin/pages/TrucksPage');
const formFieldsPage = () => import('@/admin/pages/FormFieldsPage');
const shopOrders = () => import('@/admin/pages/ShopOrdersPage');
const memberships = () => import('@/admin/pages/MembershipsPage');
const payments = () => import('@/admin/pages/PaymentRequestsPage');

const AdminLogin = L(auth, 'AdminLogin');
const AdminForgotPassword = L(auth, 'AdminForgotPassword');
const AdminResetPassword = L(auth, 'AdminResetPassword');
const AdminGuard = L(layout, 'AdminGuard');
const OperationsRecords = L(operations, 'OperationsRecordsPage');
const PaymentRequests = L(payments, 'PaymentRequestsPage');

const P = {
  dashboard: L(ops, 'DashboardPage'),
  users: L(ops, 'UsersPage'),
  sellerDetail: L(ops, 'SellerDetailPage'),
  vendorApplications: L(vendors, 'VendorApplicationsPage'),
  formOptions: L(formOptions, 'FormOptionsPage'),
  branding: L(branding, 'BrandingPage'),
  verifications: L(ops, 'VerificationsPage'),
  contactTopic: L(ops, 'ContactTopicPage'),
  categories: L(ops, 'CategoriesPage'),
  brands: L(ops, 'BrandsPage'),
  plans: L(ops, 'PlansPage'),
  homepage: L(content, 'HomepageCmsPage'),
  banners: L(content, 'BannersPage'),
  pages: L(content, 'PagesFaqsPage'),
  media: L(content, 'MediaPage'),
  mobile: L(content, 'MobileControlPage'),
  site: L(content, 'SiteSettingsPage'),
  staff: L(sys, 'StaffPage'),
  roles: L(sys, 'RolesPage'),
  audit: L(sys, 'AuditLogsPage'),
  security: L(sys, 'SecurityPage'),
  health: L(sys, 'SystemHealthPage'),
  reports: L(sys, 'ReportsPage'),
  leads: L(leads, 'LeadsPage'),
  facebookLeads: L(fbLeads, 'FacebookLeadsPage'),
  trucks: L(trucksPage, 'TrucksPage'),
  formFields: L(formFieldsPage, 'FormFieldsPage'),
  shopOrders: L(shopOrders, 'ShopOrdersPage'),
  memberships: L(memberships, 'MembershipsPage'),
  sellers: L(legacy, 'AdminSellers'),
  products: L(legacy, 'AdminProducts'),
  productEditor: L(legacy, 'AdminProductEditor'),
  requirements: L(legacy, 'AdminRequirements'),
  enquiries: L(legacy, 'AdminEnquiries'),
  loans: L(legacy, 'AdminLoans'),
  logistics: L(legacy, 'AdminLogistics'),
  contacts: L(legacy, 'AdminContacts'),
  broadcast: L(legacy, 'AdminBroadcast'),
};

/** Admin console routes: /admin/login (own layout) and the protected /admin/* shell. */
export const adminRoutes = [
  { path: '/admin/login', element: <AdminLogin />, errorElement: <RouteError /> },
  { path: '/admin/mfa', element: <AdminLogin />, errorElement: <RouteError /> },
  { path: '/admin/forgot-password', element: <AdminForgotPassword />, errorElement: <RouteError /> },
  { path: '/admin/reset-password', element: <AdminResetPassword />, errorElement: <RouteError /> },
  {
    path: '/admin',
    element: <AdminGuard />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Navigate to="/admin/dashboard" replace /> },
      { path: 'dashboard', element: <P.dashboard /> },
      { path: 'users', element: <P.users /> },
      { path: 'buyers', element: <P.users buyersOnly /> },
      { path: 'dealers', element: <P.contactTopic title="Dealer applications" description="Dealership applications submitted from the website and app." q="Dealership" /> },
      { path: 'sellers', element: <P.sellers /> },
      { path: 'sellers/:id', element: <P.sellerDetail /> },
      { path: 'vendor-applications', element: <P.vendorApplications /> },
      { path: 'form-options', element: <P.formOptions /> },
      { path: 'branding', element: <P.branding /> },
      { path: 'verifications', element: <P.verifications /> },
      { path: 'logistics-partners', element: <P.contactTopic title="Logistics partner applications" description="Transporters applying to carry EV and CKD shipments." q="Logistics partner" /> },
      { path: 'service-providers', element: <P.contactTopic title="Service provider applications" description="Lenders, marketers and legal/compliance partners applying to serve EV businesses." q="Service provider" /> },
      { path: 'brands', element: <P.brands /> },
      { path: 'categories', element: <P.categories /> },
      { path: 'products', element: <P.products /> },
      { path: 'products/review', element: <P.products /> },
      { path: 'products/:id', element: <P.productEditor /> },
      { path: 'requirements', element: <P.requirements /> },
      { path: 'enquiries', element: <P.enquiries /> },
      { path: 'leads', element: <P.leads /> },
      { path: 'facebook-leads', element: <P.facebookLeads /> },
      { path: 'trucks', element: <P.trucks /> },
      { path: 'form-fields', element: <P.formFields /> },
      { path: 'shop-orders', element: <P.shopOrders /> },
      { path: 'transport-bookings', element: <P.logistics /> },
      { path: 'loan-applications', element: <P.loans /> },
      { path: 'services', element: <P.contactTopic title="Service requests" description="Digital marketing, legal, homologation and other business-service requests." q="Service" /> },
      { path: 'support', element: <P.contacts title="Support inbox" description="Contact, support and report-a-problem requests." /> },
      { path: 'plans', element: <P.plans /> },
      { path: 'cms/homepage', element: <P.homepage /> },
      { path: 'cms/pages', element: <P.pages /> },
      { path: 'cms/mobile', element: <Navigate to="/admin/mobile-control" replace /> },
      { path: 'banners', element: <P.banners /> },
      { path: 'media', element: <P.media /> },
      { path: 'mobile-control', element: <P.mobile /> },
      { path: 'feature-flags', element: <P.mobile /> },
      { path: 'notifications', element: <P.broadcast /> },
      { path: 'campaigns', element: <OperationsRecords module="campaigns" /> },
      { path: 'reports', element: <P.reports /> },
      { path: 'staff', element: <P.staff /> },
      { path: 'roles', element: <P.roles /> },
      { path: 'audit-logs', element: <P.audit /> },
      { path: 'settings', element: <P.site /> },
      { path: 'security', element: <P.security /> },
      { path: 'system-health', element: <P.health /> },
      { path: 'quotations', element: <OperationsRecords module="quotations" /> },
      { path: 'orders', element: <OperationsRecords module="orders" /> },
      { path: 'payments', element: <PaymentRequests /> },
      { path: 'payment-records', element: <OperationsRecords module="payments" /> },
      { path: 'refunds', element: <OperationsRecords module="refunds" /> },
      { path: 'subscriptions', element: <P.memberships /> },
      { path: 'dealer-network', element: <OperationsRecords module="dealer-network" /> },
      { path: 'ads', element: <OperationsRecords module="ads" /> },
      { path: 'disputes', element: <OperationsRecords module="disputes" /> },
      { path: '*', element: <Navigate to="/admin/dashboard" replace /> },
    ],
  },
];
