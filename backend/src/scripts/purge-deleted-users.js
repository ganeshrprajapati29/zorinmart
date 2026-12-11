// Older admin "Delete user" actions only marked accounts as deleted, so their email / mobile stayed
// taken. This permanently removes those accounts (and their data) so the email can register again.
//   node src/scripts/purge-deleted-users.js          → shows how many would be removed
//   node src/scripts/purge-deleted-users.js --apply  → removes them
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { purgeUser } from '../services/accounts.js';

await connectDB();
const filter = { status: 'deleted', 'staff.roleKey': { $exists: false }, $or: [{ email: { $type: 'string' } }, { phone: { $type: 'string' } }] };
const users = await User.find(filter).select('_id email phone').lean();
console.log(`${users.length} deleted account(s) still holding an email or mobile number`);
if (process.argv.includes('--apply')) {
  for (const u of users) await purgeUser(u);
  console.log(`removed ${users.length}; remaining: ${await User.countDocuments(filter)}`);
}
await disconnectDB();
