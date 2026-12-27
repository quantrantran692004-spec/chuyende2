/** Supabase trả tối đa 1000 dòng một lượt; đọc từng đợt cho tới hết. */
export async function fetchAll<T = any>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw error;
    rows.push(...((data ?? []) as T[]));
    if (((data as T[] | null)?.length ?? 0) < 1000) return rows;
  }
}
