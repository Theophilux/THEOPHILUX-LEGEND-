import { useCallback, useEffect, useState } from 'react';
import {
  getDataSaverEnabled,
  setDataSaverEnabled,
  subscribeDataSaver,
} from '../lib/config';

export function useDataSaver() {
  const [dataSaver, setDataSaverState] = useState<boolean>(() => getDataSaverEnabled());

  useEffect(() => {
    setDataSaverState(getDataSaverEnabled());
    return subscribeDataSaver(setDataSaverState);
  }, []);

  const setDataSaver = useCallback((enabled: boolean) => {
    setDataSaverEnabled(enabled);
  }, []);

  const toggleDataSaver = useCallback(() => {
    setDataSaverEnabled(!getDataSaverEnabled());
  }, []);

  return { dataSaver, setDataSaver, toggleDataSaver };
}
