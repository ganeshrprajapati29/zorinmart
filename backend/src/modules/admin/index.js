import { Router } from 'express';
import { adminAuthenticate, auditMutations } from '../../middleware/adminAuth.js';
import { adminAuthRouter } from './auth.routes.js';
import { adminRouter } from './admin.routes.js';
import { platformRouter } from './platform.routes.js';
import { vendorsAdminRouter } from './vendors.routes.js';
import { recordsRouter } from './records.routes.js';
import { operationsRouter } from './operations.routes.js';
import { adminLeadsRouter } from './leads.routes.js';
import { adminPaymentsRouter } from './payments.routes.js';
import { adminFacebookLeadsRouter } from './facebookLeads.routes.js';
import { adminShopOrdersRouter } from './shopOrders.routes.js';
import { accountAccessRouter } from './accountAccess.routes.js';
import { adminPartsRouter } from '../account/partsBulk.routes.js';
import { adminTrucksRouter } from '../logistics/trucks.routes.js';

/**
 * /api/v1/admin — sign-in endpoints are public (rate-limited); everything else requires an admin
 * console session, a per-route permission, and is audited once here.
 */
export const adminRoot = Router();
adminRoot.use('/auth', adminAuthRouter);
adminRoot.use(adminAuthenticate, auditMutations('admin'));
adminRoot.use(adminPartsRouter); // before adminRouter: /products/:id would match /products/bulk-parts-template
adminRoot.use(adminRouter);
adminRoot.use(platformRouter);
adminRoot.use(vendorsAdminRouter);
adminRoot.use(recordsRouter);
adminRoot.use(operationsRouter);
adminRoot.use(adminLeadsRouter);
adminRoot.use(adminPaymentsRouter);
adminRoot.use(adminFacebookLeadsRouter);
adminRoot.use(adminShopOrdersRouter);
adminRoot.use(accountAccessRouter);
adminRoot.use(adminTrucksRouter);
