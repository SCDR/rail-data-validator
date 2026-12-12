import { useEffect, useRef, useState } from 'react';
import {
  countDataCollectRecords,
  listDataCollectRecords,
  setupDataCollectDB,
} from '@/services/records/sqlite';

export function useHistoryRecords(onError: (error: unknown) => void) {
  const [limit, setLimit] = useState(20);
  const [offset, setOffset] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState<
    Awaited<ReturnType<typeof listDataCollectRecords>>
  >([]);
  const [listVersion, setListVersion] = useState(0);
  const [countVersion, setCountVersion] = useState(0);
  const countRequest = useRef<
    { version: number; result: Promise<number> } | undefined
  >(undefined);

  const refreshRecords = (countChanged = false) => {
    if (countChanged) setCountVersion((version) => version + 1);
    setListVersion((version) => version + 1);
  };

  useEffect(() => {
    let current = true;
    setLoading(true);

    const load = async () => {
      try {
        await setupDataCollectDB();
        if (!current) return;
        if (countRequest.current?.version !== countVersion) {
          const request = {
            version: countVersion,
            result: countDataCollectRecords(),
          };
          countRequest.current = request;
          void request.result.catch(() => {
            if (countRequest.current === request)
              countRequest.current = undefined;
          });
        }
        const total = await countRequest.current.result;
        if (!current) return;
        setTotalCount(total);
        const lastOffset = Math.floor(Math.max(0, total - 1) / limit) * limit;
        if (offset > lastOffset) {
          setOffset(lastOffset);
          return;
        }
        const rows = await listDataCollectRecords(limit, offset);
        if (current) setRecords(rows);
      } catch (error) {
        if (current) {
          onError(error);
        }
      } finally {
        if (current) setLoading(false);
      }
    };

    void load();
    return () => {
      current = false;
    };
  }, [limit, offset, listVersion, countVersion, onError]);

  const onPageChange = (page: number, pageSize: number) => {
    setLimit(pageSize);
    setOffset((page - 1) * pageSize);
  };

  return {
    limit,
    offset,
    totalCount,
    loading,
    records,
    refreshRecords,
    onPageChange,
  };
}
