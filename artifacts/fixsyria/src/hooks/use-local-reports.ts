import { useSyncExternalStore } from 'react';
import type { Report } from '@workspace/api-client-react';
import {
  getLocalReport, getLocalReportList, getLocalSummary, getReportSnapshot, subscribeToReports,
} from '@/lib/local-reports';

export function useLocalReportList(params: Parameters<typeof getLocalReportList>[0]) {
  const reports = useSyncExternalStore(subscribeToReports, getReportSnapshot, getReportSnapshot);
  return {
    data: getLocalReportList(params),
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: async () => ({ data: getLocalReportList(params) }),
    reports,
  };
}

export function useLocalReport(id: number) {
  const reports = useSyncExternalStore(subscribeToReports, getReportSnapshot, getReportSnapshot);
  const data = reports.find((report) => report.id === id);
  return {
    data,
    isLoading: false,
    isError: false,
    refetch: async () => ({ data: getLocalReport(id) }),
  };
}

export function useLocalSummary() {
  const reports = useSyncExternalStore(subscribeToReports, getReportSnapshot, getReportSnapshot);
  return { data: getLocalSummary(), reports };
}

export type LocalReport = Report;
