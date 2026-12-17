// BUG-008: phiếu lương cá nhân (/api/toi/payslips/{id}) trả kèm tổng quỹ lương và số nhân viên của cả kỳ.
import { login, sql, verdict } from './lib.mjs';

const waiter = await login('nam.hoang');
const pid = sql("SELECT p.id FROM payroll_periods p JOIN payrolls pr ON pr.period_id = p.id JOIN users u ON u.id = pr.user_id WHERE u.username = 'nam.hoang' ORDER BY p.id LIMIT 1");
const r = await waiter.req('GET', `/api/toi/payslips/${pid}`);
const p = r.data?.period ?? {};
verdict('BUG-008', r.status === 200 && (p.total !== undefined || p.employeeCount !== undefined),
  `nam.hoang GET /api/toi/payslips/${pid} → ${r.status}, period = ${JSON.stringify(p)}`);
