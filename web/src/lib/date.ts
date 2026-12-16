export function dayObject(date: string) {
  return new Date(`${date}T12:00:00`);
}

export function formatDate(date: Date): string {
  return [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export function addDays(date: string, amount: number) {
  const next = dayObject(date);
  next.setDate(next.getDate() + amount);
  return formatDate(next);
}

export function moveMonth(month: string, amount: number) {
  const next = dayObject(`${month}-01`);
  next.setMonth(next.getMonth() + amount);
  return formatDate(next).slice(0, 7);
}
