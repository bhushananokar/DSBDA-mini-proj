import { useState, useCallback } from 'react';
import { getStock, StockData } from '../api/endpoints';

export function useStockData() {
  const [data, setData] = useState<StockData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStock = useCallback(async (ticker: string, startDate: string, endDate: string) => {
    setLoading(true);
    try {
      const result = await getStock(ticker, startDate, endDate);
      setData(result);
      setError(null);
    } catch (err) {
      setError('Failed to fetch stock data');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  return { data, loading, error, fetchStock };
}
