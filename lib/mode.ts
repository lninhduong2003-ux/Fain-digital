// Demo chỉ bật khi DEMO_MODE=1. Không có khoá → đọc sheet qua link công khai.
export const isDemo = () => process.env.DEMO_MODE === '1';
