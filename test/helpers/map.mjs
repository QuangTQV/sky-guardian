// Nạp trước bộ test (node --import): chọn bản đồ theo biến môi trường SG_MAP để chạy lại cùng bộ test trên bản đồ đó.
import { setMap } from '../../src/islands.js';

if (process.env.SG_MAP) setMap(process.env.SG_MAP);
