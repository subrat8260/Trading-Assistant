import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import autoSignalService from '../services/autoSignalService';

export const AUTO_SIGNAL_KEYS = {
  all: ['auto-signals'],
  list: () => [...AUTO_SIGNAL_KEYS.all, 'list'],
  detail: (id) => [...AUTO_SIGNAL_KEYS.all, 'detail', id],
  assetsAnalysis: (params) => [...AUTO_SIGNAL_KEYS.all, 'assets-analysis', params],
};

const isActiveStatus = (status) => status === 'SCHEDULED' || status === 'RUNNING';

export const useAutoSignalJobs = () => {
  return useQuery({
    queryKey: AUTO_SIGNAL_KEYS.list(),
    queryFn: () => autoSignalService.listJobs(),
    refetchInterval: (query) => {
      const jobs = query.state.data?.data?.jobs || [];
      return jobs.some((job) => isActiveStatus(job.status)) ? 3000 : false;
    },
  });
};

export const useAutoSignalJob = (id) => {
  return useQuery({
    queryKey: AUTO_SIGNAL_KEYS.detail(id),
    queryFn: () => autoSignalService.getJob(id),
    enabled: Boolean(id),
    refetchInterval: (query) => {
      const job = query.state.data?.data?.job;
      return job && isActiveStatus(job.status) ? 2500 : false;
    },
  });
};

export const useCreateAutoSignalJob = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data) => autoSignalService.createJob(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: AUTO_SIGNAL_KEYS.all });
    },
  });
};

export const useStopAutoSignalJob = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id) => autoSignalService.stopJob(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: AUTO_SIGNAL_KEYS.list() });
      queryClient.invalidateQueries({ queryKey: AUTO_SIGNAL_KEYS.detail(id) });
    },
  });
};

export const useDeleteAutoSignalJob = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id) => autoSignalService.deleteJob(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: AUTO_SIGNAL_KEYS.all });
    },
  });
};

export const useAssetsAnalysis = (params = {}) => {
  return useQuery({
    queryKey: AUTO_SIGNAL_KEYS.assetsAnalysis(params),
    queryFn: () => autoSignalService.getAssetsAnalysis(params),
  });
};

export const useUpdateSlotOutcome = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ jobId, slotIndex, outcome }) =>
      autoSignalService.updateSlotOutcome(jobId, slotIndex, outcome),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: AUTO_SIGNAL_KEYS.all });
    },
  });
};

export const useToggleAssetLock = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ locked, slots }) => autoSignalService.toggleAssetLock(locked, slots),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: AUTO_SIGNAL_KEYS.all });
    },
  });
};
