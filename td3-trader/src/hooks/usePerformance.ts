import { useEffect, useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import { getPerformance } from '../api/endpoints';

export function usePerformance() {
  const { modelStatus, setPerformance } = useAppStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performance = useAppStore((s) => s.performance);

  useEffect(() => {
    if (modelStatus === 'ready' && performance === null) {
      const fetchPerformance = async () => {
        setLoading(true);
        try {
          const data = await getPerformance();
          setPerformance(data);
          setError(null);
        } catch (err) {
          setError('Failed to fetch performance data');
          console.error(err);
        } finally {
          setLoading(false);
        }
      };
      fetchPerformance();
    }
  }, [modelStatus, performance, setPerformance]);

  return { loading, error };
}
