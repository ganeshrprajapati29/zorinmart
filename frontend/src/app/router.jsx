import { lazy } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { NotFound, RouteError, Unauthorized } from '@/pages/errors/Errors';
import Home from '@/pages/public/Home';
import { adminRoutes } from '@/admin/adminRoutes';

// Route-level code splitting for everything except the homepage.
const Categories = lazy(() => import('@/pages/public/Categories'));
const Category = lazy(() => import('@/pages/public/Category'));
const Search = lazy(() => import('@/pages/public/Search'));
const ProductDetail = lazy(() => import('@/pages/public/ProductDetail'));
const Suppliers = lazy(() => import('@/pages/public/Suppliers'));
const SupplierDetail = lazy(() => import('@/pages/public/SupplierDetail'));
const Region = lazy(() => import('@/pages/public/Region'));
const PostRequirement = lazy(() => import('@/pages/public/PostRequirement'));
const Brands = lazy(() => import('@/pages/public/Brands').then((m) => ({ default: m.Brands })));
const BrandDetail = lazy(() => import('@/pages/public/Brands').then((m) => ({ default: m.BrandDetail })));
const info = (name) => lazy(() => import('@/pages/public/InfoPages').then((m) => ({ default: m[name] })));
const Sell = info('Sell');
const Packages = info('Packages');
const Advertise = info('Advertise');
const Contact = info('Contact');
const FAQ = info('FAQ');
const CmsPage = info('CmsPage');
const Services = info('Services');
const Logistics = info('Logistics');
const truckPage = (name) => lazy(() => import('@/pages/logistics/TruckPages').then((m) => ({ default: m[name] })));
const TruckSearchPage = truckPage('TruckSearchPage');
const MyTruckBookings = truckPage('MyTruckBookings');
const SellerTrucks = truckPage('SellerTrucks');
const SellerTruckBookings = truckPage('SellerTruckBookings');
const Loans = info('Loans');
const auth = (name) => lazy(() => import('@/pages/auth/AuthPages').then((m) => ({ default: m[name] })));
const Login = auth('Login');
const Register = auth('Register');
const VerifyOTP = auth('VerifyOTP');
const ForgotPassword = auth('ForgotPassword');
const ResetPassword = auth('ResetPassword');
const buyerPage = (name) => lazy(() => import('@/pages/buyer/BuyerPages').then((m) => ({ default: m[name] })));
const sellerPage = (name) => lazy(() => import('@/pages/seller/SellerPages').then((m) => ({ default: m[name] })));
const BuyerDashboard = buyerPage('BuyerDashboard');
const BuyerRequirements = buyerPage('BuyerRequirements');
const BuyerEnquiries = buyerPage('BuyerEnquiries');
const SellerDashboard = sellerPage('SellerDashboard');
const SellerEnquiries = sellerPage('SellerEnquiries');
const SellerCompany = sellerPage('SellerCompany');
const sp = (name) => lazy(() => import('@/pages/seller/SellerProducts').then((m) => ({ default: m[name] })));
const SellerProducts = sp('SellerProducts');
const sg = (name) => lazy(() => import('@/pages/seller/SellerGrowth').then((m) => ({ default: m[name] })));
const SellerStorefront = sg('SellerStorefront');
const SellerFacebookLeads = sg('SellerFacebookLeads');
const SellerProductEditor = sp('SellerProductEditor');
const acct = (name) => lazy(() => import('@/pages/shared/AccountPages').then((m) => ({ default: m[name] })));
const Notifications = acct('Notifications');
const MyServiceRequests = acct('MyServiceRequests');
const AccountSettings = acct('AccountSettings');
const MemberLeads = lazy(() => import('@/pages/shared/MemberLeads').then((m) => ({ default: m.MemberLeads })));
const PaymentCheckout = lazy(() => import('@/pages/shared/ManualPayments').then((m) => ({ default: m.PaymentCheckout })));
const PaymentDetails = lazy(() => import('@/pages/shared/ManualPayments').then((m) => ({ default: m.PaymentDetails })));
const MyPayments = lazy(() => import('@/pages/shared/ManualPayments').then((m) => ({ default: m.MyPayments })));
const shop = (name) => lazy(() => import('@/pages/shop/ShopPages').then((m) => ({ default: m[name] })));
const CartPage = shop('CartPage');
const CheckoutPage = shop('CheckoutPage');
const PayPage = shop('PayPage');
const MyOrders = shop('MyOrders');
const OrderDetail = shop('OrderDetail');
const SellerOrders = shop('SellerOrders');
const SellerOrderDetail = shop('SellerOrderDetail');
const DeleteAccountInfo = info('DeleteAccountInfo');
const PhotoCredits = info('PhotoCredits');
const BecomeVendor = lazy(() => import('@/pages/vendor/BecomeVendor').then((m) => ({ default: m.BecomeVendor })));

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/categories', element: <Categories /> },
      { path: '/category/:slug', element: <Category /> },
      { path: '/category/:slug/:subslug', element: <Category /> },
      { path: '/search', element: <Search /> },
      { path: '/product/:slug', element: <ProductDetail /> },
      { path: '/suppliers', element: <Suppliers /> },
      { path: '/supplier/:slug', element: <SupplierDetail /> },
      { path: '/brands', element: <Brands /> },
      { path: '/brand/:slug', element: <BrandDetail /> },
      { path: '/regions/:stateSlug', element: <Region /> },
      { path: '/post-requirement', element: <PostRequirement /> },
      { path: '/sell', element: <Sell /> },
      { path: '/become-a-vendor', element: <BecomeVendor /> },
      { path: '/packages', element: <Packages /> },
      { path: '/advertise', element: <Advertise /> },
      { path: '/contact', element: <Contact /> },
      { path: '/faq', element: <FAQ /> },
      { path: '/services', element: <Services /> },
      { path: '/services/:slug', element: <Services /> },
      { path: '/logistics', element: <Logistics /> },
      { path: '/trucks', element: <TruckSearchPage /> },
      { path: '/loans', element: <Loans /> },
      { path: '/delete-account', element: <DeleteAccountInfo /> },
      { path: '/photo-credits', element: <PhotoCredits /> },
      ...['about', 'privacy', 'terms', 'refund-policy', 'shipping-policy'].map((p) => ({ path: `/${p}`, element: <CmsPage /> })),
      { element: <ProtectedRoute />, children: [{ path: '/cart', element: <CartPage /> }, { path: '/cart/checkout', element: <CheckoutPage /> }, { path: '/pay/:id', element: <PayPage /> }] },
      { path: '/login', element: <Login /> },
      { path: '/register', element: <Register /> },
      { path: '/verify-otp', element: <VerifyOTP /> },
      { path: '/forgot-password', element: <ForgotPassword /> },
      { path: '/reset-password', element: <ResetPassword /> },
      { path: '/unauthorized', element: <Unauthorized /> },
      { path: '/not-found', element: <NotFound /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '/leads', element: <ProtectedRoute />, errorElement: <RouteError />, children: [{ element: <DashboardLayout area="buyer" />, children: [{ index: true, element: <MemberLeads /> }] }] },
  { element: <ProtectedRoute />, errorElement: <RouteError />, children: [{ element: <DashboardLayout area="buyer" />, children: [{ path: '/checkout/:planId', element: <PaymentCheckout /> }, { path: '/payments', element: <MyPayments /> }, { path: '/orders', element: <MyOrders /> }, { path: '/orders/:id', element: <OrderDetail /> }, { path: '/payments/:id', element: <PaymentDetails /> }] }] },
  {
    path: '/buyer',
    element: <ProtectedRoute role="buyer" />,
    errorElement: <RouteError />,
    children: [
      {
        element: <DashboardLayout area="buyer" />,
        children: [
          { index: true, element: <BuyerDashboard /> },
          { path: 'requirements', element: <BuyerRequirements /> },
          { path: 'leads', element: <MemberLeads /> },
          { path: 'enquiries', element: <BuyerEnquiries /> },
          { path: 'services', element: <MyServiceRequests /> },
          { path: 'truck-bookings', element: <MyTruckBookings /> },
          { path: 'notifications', element: <Notifications /> },
          { path: 'settings', element: <AccountSettings /> },
        ],
      },
    ],
  },
  {
    path: '/seller',
    element: <ProtectedRoute role="seller" />,
    errorElement: <RouteError />,
    children: [
      {
        element: <DashboardLayout area="seller" />,
        children: [
          { index: true, element: <SellerDashboard /> },
          { path: 'enquiries', element: <SellerEnquiries /> },
          { path: 'leads', element: <MemberLeads /> },
          { path: 'company', element: <SellerCompany /> },
          { path: 'storefront', element: <SellerStorefront /> },
          { path: 'orders', element: <SellerOrders /> },
          { path: 'orders/:id', element: <SellerOrderDetail /> },
          { path: 'facebook-leads', element: <SellerFacebookLeads /> },
          { path: 'trucks', element: <SellerTrucks /> },
          { path: 'parcel', element: <MyServiceRequests show={['parcel']} /> },
          { path: 'loans', element: <MyServiceRequests show={['loans']} /> },
          { path: 'truck-bookings', element: <SellerTruckBookings /> },
          { path: 'products', element: <SellerProducts /> },
          { path: 'products/:id', element: <SellerProductEditor /> },
          { path: 'notifications', element: <Notifications /> },
          { path: 'settings', element: <AccountSettings /> },
        ],
      },
    ],
  },
  ...adminRoutes,
]);
