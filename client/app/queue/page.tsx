'use client';

import { useEffect, useState } from 'react';
import { Play, Eye, RefreshCw, Clock, Send, AlertCircle } from 'lucide-react';
import { Lead } from '@/lib/db';
import Button from '@/components/Button';
import StatusBadge from '@/components/StatusBadge';

export default function QueuePage() {
  const [readyLeads, setReadyLeads] = useState<Lead[]>([]);
  const [upcomingLeads, setUpcomingLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<any>(null);

  const fetchQueue = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/queue');
      const data = await res.json();
      setReadyLeads(data.ready || []);
      setUpcomingLeads(data.upcoming || []);
    } catch (error) {
      console.error('Error fetching queue:', error);
    } finally {
      setLoading(false);
    }
  };

  const runQueue = async (dryRun = false) => {
    setSending(true);
    try {
      const res = await fetch(`/api/send${dryRun ? '?dry=true' : ''}`, {
        method: 'POST',
      });
      const data = await res.json();
      setLastResult(data);
      
      if (!dryRun) {
        fetchQueue();
      }
    } catch (error) {
      console.error('Error running queue:', error);
      setLastResult({ error: 'Failed to run queue' });
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, []);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return 'Now';
    const date = new Date(dateStr);
    return date.toLocaleString();
  };

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Send Queue</h1>
          <p className="text-gray-500 mt-1">
            {readyLeads.length} leads ready to send
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button 
            variant="secondary" 
            onClick={() => fetchQueue()}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button 
            variant="secondary"
            onClick={() => runQueue(true)}
            disabled={sending || readyLeads.length === 0}
          >
            <Eye className="w-4 h-4 mr-2" />
            Dry Run
          </Button>
          <Button 
            onClick={() => runQueue(false)}
            disabled={sending || readyLeads.length === 0}
            loading={sending}
          >
            <Play className="w-4 h-4 mr-2" />
            Run Queue Now
          </Button>
        </div>
      </div>

      {/* Last Result */}
      {lastResult && (
        <div className={`mb-6 p-4 rounded-xl border ${
          lastResult.error 
            ? 'bg-red-50 border-red-200' 
            : 'bg-green-50 border-green-200'
        }`}>
          <div className="flex items-start gap-3">
            {lastResult.error ? (
              <AlertCircle className="w-5 h-5 text-red-500 mt-0.5" />
            ) : (
              <Send className="w-5 h-5 text-green-500 mt-0.5" />
            )}
            <div>
              {lastResult.error ? (
                <p className="text-red-800">{lastResult.error}</p>
              ) : (
                <>
                  <p className="font-medium text-green-800">
                    {lastResult.dryRun ? 'Dry Run Complete' : 'Queue Processed'}
                  </p>
                  <p className="text-sm text-green-700 mt-1">
                    Processed: {lastResult.processed} | 
                    Sent: {lastResult.sent} | 
                    Failed: {lastResult.failed}
                  </p>
                </>
              )}
            </div>
            <button 
              onClick={() => setLastResult(null)}
              className="ml-auto text-gray-400 hover:text-gray-600"
            >
              ×
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ready to Send */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
            <div className="flex items-center gap-2">
              <Send className="w-5 h-5 text-brand-600" />
              <h2 className="font-semibold text-gray-900">Ready to Send</h2>
              <span className="ml-auto text-sm text-gray-500">
                {readyLeads.length} leads
              </span>
            </div>
          </div>
          <div className="divide-y divide-gray-200 max-h-96 overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center text-gray-500">Loading...</div>
            ) : readyLeads.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                <Clock className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                No leads ready to send
              </div>
            ) : (
              readyLeads.map((lead) => (
                <div key={lead.id} className="px-6 py-4 hover:bg-gray-50">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-gray-900">
                        {lead.name || lead.email}
                      </p>
                      <p className="text-sm text-gray-500">{lead.email}</p>
                    </div>
                    <div className="text-right">
                      <StatusBadge status={lead.status} />
                      <p className="text-xs text-gray-400 mt-1">
                        Step {lead.sequence_step}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Upcoming */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-yellow-600" />
              <h2 className="font-semibold text-gray-900">Upcoming</h2>
              <span className="ml-auto text-sm text-gray-500">
                {upcomingLeads.length} leads
              </span>
            </div>
          </div>
          <div className="divide-y divide-gray-200 max-h-96 overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center text-gray-500">Loading...</div>
            ) : upcomingLeads.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                <Clock className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                No upcoming sends
              </div>
            ) : (
              upcomingLeads.map((lead) => (
                <div key={lead.id} className="px-6 py-4 hover:bg-gray-50">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-gray-900">
                        {lead.name || lead.email}
                      </p>
                      <p className="text-sm text-gray-500">{lead.email}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-600">
                        Step {lead.sequence_step}
                      </p>
                      <p className="text-xs text-gray-400 mt-1">
                        {formatDate(lead.next_send_at)}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


