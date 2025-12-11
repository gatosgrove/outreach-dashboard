'use client';

import { useEffect, useState } from 'react';
import { Users, Mail, Send, CheckCircle, AlertCircle, Clock } from 'lucide-react';
import StatCard from '@/components/StatCard';
import PieChart from '@/components/PieChart';
import StatusBadge from '@/components/StatusBadge';

interface Stats {
  total: number;
  uncontacted: number;
  sent: number;
  replied: number;
  exhausted: number;
  error: number;
  importedToday: number;
  sentToday: number;
}

interface Activity {
  id: number;
  name: string;
  email: string;
  status: string;
  sequence_step: number;
  created_at: string;
  next_send_at: string | null;
}

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const [statsRes, activityRes] = await Promise.all([
          fetch('/api/stats'),
          fetch('/api/stats/activity')
        ]);
        
        const statsData = await statsRes.json();
        const activityData = await activityRes.json();
        
        setStats(statsData);
        setActivity(activityData.activity || []);
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
      } finally {
        setLoading(false);
      }
    }
    
    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600"></div>
      </div>
    );
  }

  const chartData = stats ? [
    { label: 'Uncontacted', value: stats.uncontacted, color: '#9CA3AF' },
    { label: 'Sent', value: stats.sent, color: '#3B82F6' },
    { label: 'Replied', value: stats.replied, color: '#22C55E' },
    { label: 'Exhausted', value: stats.exhausted, color: '#EAB308' },
    { label: 'Error', value: stats.error, color: '#EF4444' },
  ].filter(d => d.value > 0) : [];

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 mt-1">Overview of your outreach campaign</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <StatCard
          title="Total Leads"
          value={stats?.total || 0}
          icon={Users}
        />
        <StatCard
          title="Imported Today"
          value={stats?.importedToday || 0}
          icon={Clock}
          change="New leads"
          changeType="neutral"
        />
        <StatCard
          title="Emails Sent"
          value={stats?.sent || 0}
          icon={Send}
        />
        <StatCard
          title="Replies"
          value={stats?.replied || 0}
          icon={CheckCircle}
          change={stats && stats.sent > 0 
            ? `${Math.round((stats.replied / stats.sent) * 100)}% rate` 
            : '0% rate'}
          changeType="positive"
        />
      </div>

      {/* Charts & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status Distribution */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Lead Status Distribution</h2>
          {chartData.length > 0 ? (
            <PieChart data={chartData} />
          ) : (
            <div className="flex items-center justify-center h-64 text-gray-400">
              No data available
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h2>
          <div className="space-y-3 max-h-80 overflow-y-auto">
            {activity.length > 0 ? (
              activity.map((item) => (
                <div 
                  key={item.id}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {item.name || item.email}
                    </p>
                    <p className="text-xs text-gray-500">
                      Step {item.sequence_step}
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center h-48 text-gray-400">
                <AlertCircle className="w-8 h-8 mb-2" />
                <p>No recent activity</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


