import { db } from "./index";
import {orders} from "./schema"

const alice = 'alice@example.com';

await db.insert(orders).values([
    { id: 'ORD-1001', customerEmail: alice, item: 'Wireless headphones', status: 'delivered', totalCents: 3999 },
    { id: 'ORD-1002', customerEmail: alice, item: 'Standing desk', status: 'delivered', totalCents: 42900 },
    { id: 'ORD-1003', customerEmail: alice, item: 'USB-C cable', status: 'shipped', totalCents: 1299 },
    { id: 'ORD-2001', customerEmail: 'bob@example.com', item: 'Keyboard', status: 'delivered', totalCents: 8900 },
]).onConflictDoNothing()