import { useEffect, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';
import { getStatus } from '../api/endpoints';

export function usePollingStatus() {
  const { modelStatus, setModelStatus, setMetrics, setTrainedInfo, setTrainingProgress } = useAppStore();
  const intervalRef = useRef<number | null>(null);

  // On mount: sync with whatever the backend already knows.
  // This handles page refreshes after a completed (or in-progress) training run.
  useEffect(() => {
    const syncInitialStatus = async () => {
      try {
        const status = await getStatus();
        if (status.status === 'ready') {
          setModelStatus('ready');
          if (status.metrics) setMetrics(status.metrics);
          if (status.ticker && status.date_range) setTrainedInfo(status.ticker, status.date_range);
        } else if (status.status === 'training') {
          setModelStatus('training');
          if (status.progress) setTrainingProgress(status.progress);
        }
      } catch {
        // Backend not reachable on load — stay idle, user will train manually.
      }
    };
    syncInitialStatus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (modelStatus === 'training') {
      intervalRef.current = window.setInterval(async () => {
        try {
          const status = await getStatus();
          if (status.progress) setTrainingProgress(status.progress);
          if (status.status !== 'training') {
            setModelStatus(status.status, status.error);
            if (status.metrics) setMetrics(status.metrics);
            if (status.ticker && status.date_range) setTrainedInfo(status.ticker, status.date_range);
            setTrainingProgress(null);
            if (intervalRef.current) clearInterval(intervalRef.current);
          }
        } catch (error) {
          console.error('Polling error:', error);
          setModelStatus('error', 'Failed to poll status');
          setTrainingProgress(null);
          if (intervalRef.current) clearInterval(intervalRef.current);
        }
      }, 1500);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [modelStatus, setModelStatus, setMetrics, setTrainedInfo, setTrainingProgress]);
}
