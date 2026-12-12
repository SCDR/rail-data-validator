import { act, renderHook, waitFor } from '@testing-library/react';
import {
  countDataCollectRecords,
  listDataCollectRecords,
} from '@/services/records/sqlite';
import { useHistoryRecords } from './useHistoryRecords';

jest.mock('@/services/records/sqlite', () => ({
  setupDataCollectDB: jest.fn(async () => {}),
  countDataCollectRecords: jest.fn(async () => 41),
  listDataCollectRecords: jest.fn(async (_, offset) => [
    { id: 41 - offset, created_at: 1 },
  ]),
}));

const onError = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(countDataCollectRecords).mockResolvedValue(41);
});

it('only fetches the requested page until records are added, removed, or explicitly refreshed', async () => {
  const { result } = renderHook(() => useHistoryRecords(onError));
  await waitFor(() => expect(result.current.records[0]?.id).toBe(41));
  act(() => result.current.onPageChange(2, 20));
  await waitFor(() => expect(result.current.records[0]?.id).toBe(21));
  expect(listDataCollectRecords).toHaveBeenLastCalledWith(20, 20);
  expect(countDataCollectRecords).toHaveBeenCalledTimes(1);
  act(() => result.current.refreshRecords());
  await waitFor(() => expect(listDataCollectRecords).toHaveBeenCalledTimes(3));
  expect(countDataCollectRecords).toHaveBeenCalledTimes(1);
  act(() => result.current.onPageChange(3, 20));
  await waitFor(() => expect(result.current.records[0]?.id).toBe(1));

  jest.mocked(countDataCollectRecords).mockResolvedValue(40);
  act(() => result.current.refreshRecords(true));
  await waitFor(() => expect(result.current.records[0]?.id).toBe(21));
  expect(result.current.offset).toBe(20);
  expect(result.current.totalCount).toBe(40);
  expect(countDataCollectRecords).toHaveBeenCalledTimes(2);
  expect(onError).not.toHaveBeenCalled();
});

it('does not let a slow older page replace the latest page', async () => {
  let finish: (() => void) | undefined;
  jest.mocked(listDataCollectRecords).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve([{ id: 99, created_at: 1 }]);
      }),
  );
  const { result } = renderHook(() => useHistoryRecords(onError));
  await waitFor(() => expect(finish).toBeDefined());
  act(() => result.current.onPageChange(2, 20));
  await waitFor(() => expect(result.current.records[0]?.id).toBe(21));
  await act(async () => {
    finish?.();
  });
  expect(result.current.records[0]?.id).toBe(21);
  expect(countDataCollectRecords).toHaveBeenCalledTimes(1);
});
