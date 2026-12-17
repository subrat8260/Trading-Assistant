import api from './api';

export const autoSignalService = {
  /**
   * Create and start a new scheduled auto-signal job
   */
  createJob: (data) => {
    return api.post('/auto-signals', data);
  },

  /**
   * List all auto-signal jobs for the current user
   */
  listJobs: () => {
    return api.get('/auto-signals');
  },

  /**
   * Get detailed job and complete signal report
   */
  getJob: (id) => {
    return api.get(`/auto-signals/${id}`);
  },

  /**
   * Stop an active scheduled/running job
   */
  stopJob: (id) => {
    return api.post(`/auto-signals/${id}/stop`);
  },

  /**
   * Delete an auto-signal job
   */
  deleteJob: (id) => {
    return api.delete(`/auto-signals/${id}`);
  },

  /**
   * Download complete auto-signal report as CSV
   */
  exportCsv: async (id, filenameHint = 'auto_signal_report') => {
    const response = await api.get(`/auto-signals/${id}/export`, {
      responseType: 'blob',
    });

    const blob = new Blob([response], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${filenameHint}_${id}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  /**
   * Fetch grouped per-asset historical auto-signals and win-ratio analytics
   */
  getAssetsAnalysis: (params = {}) => {
    return api.get('/auto-signals/assets-analysis', { params });
  },

  /**
   * Mark a generated auto-signal slot as CORRECT, INCORRECT, or UNMARKED
   */
  updateSlotOutcome: (jobId, slotIndex, outcome) => {
    return api.patch(`/auto-signals/${jobId}/slots/${slotIndex}/outcome`, { outcome });
  },

  /**
   * Lock or unlock an asset's verified signal outcomes
   */
  toggleAssetLock: (locked, slots) => {
    return api.patch('/auto-signals/assets-analysis/lock', { locked, slots });
  },
};

export default autoSignalService;
