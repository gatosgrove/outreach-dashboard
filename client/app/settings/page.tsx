'use client';

import { useState } from 'react';
import { Mail, Lock, Send, AlertTriangle } from 'lucide-react';
import Button from '@/components/Button';

export default function SettingsPage() {
  const [smtpEmail, setSmtpEmail] = useState(process.env.NEXT_PUBLIC_ZOHO_EMAIL || '');
  const [dailyLimit, setDailyLimit] = useState('100');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    // In a real app, you'd save these to a config file or database
    setTimeout(() => {
      setSaving(false);
      alert('Settings saved! Note: SMTP credentials must be set in .env file.');
    }, 500);
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-500 mt-1">Configure your outreach system</p>
      </div>

      <div className="max-w-2xl space-y-6">
        {/* SMTP Settings */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
            <div className="flex items-center gap-2">
              <Mail className="w-5 h-5 text-gray-600" />
              <h2 className="font-semibold text-gray-900">SMTP Configuration</h2>
            </div>
          </div>
          <div className="p-6 space-y-4">
            <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-yellow-600 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-yellow-800">
                    SMTP credentials are stored in .env file
                  </p>
                  <p className="text-sm text-yellow-700 mt-1">
                    Edit the .env file in the project root to update SMTP settings.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                SMTP Host
              </label>
              <input
                type="text"
                value="smtp.zoho.com"
                disabled
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-50 text-gray-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                SMTP Port
              </label>
              <input
                type="text"
                value="465 (SSL)"
                disabled
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-50 text-gray-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email Address
              </label>
              <div className="relative">
                <input
                  type="email"
                  value={smtpEmail || '••••••••@zoho.com'}
                  disabled
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-50 text-gray-500"
                />
                <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Set via ZOHO_EMAIL in .env
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                App Password
              </label>
              <div className="relative">
                <input
                  type="password"
                  value="••••••••••••"
                  disabled
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-50 text-gray-500"
                />
                <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Set via ZOHO_APP_PASSWORD in .env
              </p>
            </div>
          </div>
        </div>

        {/* Sending Limits */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
            <div className="flex items-center gap-2">
              <Send className="w-5 h-5 text-gray-600" />
              <h2 className="font-semibold text-gray-900">Sending Limits</h2>
            </div>
          </div>
          <div className="p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Daily Sending Limit
              </label>
              <input
                type="number"
                value={dailyLimit}
                onChange={(e) => setDailyLimit(e.target.value)}
                className="w-32 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Maximum emails to send per day (recommended: 50-100 for Zoho)
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Delay Between Emails
              </label>
              <input
                type="text"
                value="3 seconds"
                disabled
                className="w-32 px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-50 text-gray-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Configured in sendQueue.js
              </p>
            </div>
          </div>
        </div>

        {/* .env Template */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
            <h2 className="font-semibold text-gray-900">.env Template</h2>
          </div>
          <div className="p-6">
            <pre className="p-4 bg-gray-900 text-gray-100 rounded-lg text-sm overflow-x-auto">
{`# Zoho SMTP Configuration
ZOHO_EMAIL=your-email@zoho.com
ZOHO_APP_PASSWORD=your-app-specific-password

# Get your app password from:
# https://accounts.zoho.com/home#security/security_pwd`}
            </pre>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end">
          <Button onClick={handleSave} loading={saving}>
            Save Settings
          </Button>
        </div>
      </div>
    </div>
  );
}


