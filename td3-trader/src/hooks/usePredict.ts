import { useEffect, useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import { getPredict } from '../api/endpoints';

export function usePredict() {
  const { modelStatus, setPrediction } = useAppStore();
  const prediction = useAppStore((s) => s.prediction);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (modelStatus === 'ready' && prediction === null) {
      const fetchPredict = async () => {
        setLoading(true);
        try {
          const data = await getPredict();
          setPrediction(data);
          setError(null);
        } catch (err) {
          setError('Failed to fetch prediction');
          console.error(err);
        } finally {
          setLoading(false);
        }
      };
      fetchPredict();
    }
  }, [modelStatus, prediction, setPrediction]);

  return { loading, error };
}
