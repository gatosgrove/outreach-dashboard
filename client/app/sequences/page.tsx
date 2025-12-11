'use client';

import { useEffect, useState } from 'react';
import { Plus, Edit2, Trash2, Mail, Clock, Save, X } from 'lucide-react';
import Button from '@/components/Button';

interface SequenceStep {
  step: number;
  subject: string;
  delay_hours: number;
  body: string;
}

interface Sequence {
  name: string;
  steps: SequenceStep[];
}

export default function SequencesPage() {
  const [sequences, setSequences] = useState<string[]>([]);
  const [selectedSequence, setSelectedSequence] = useState<string | null>(null);
  const [sequenceData, setSequenceData] = useState<SequenceStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingStep, setEditingStep] = useState<number | null>(null);

  const fetchSequences = async () => {
    try {
      const res = await fetch('/api/sequences');
      const data = await res.json();
      setSequences(data.sequences || []);
    } catch (error) {
      console.error('Error fetching sequences:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchSequence = async (name: string) => {
    try {
      const res = await fetch(`/api/sequences/${name}`);
      const data = await res.json();
      setSequenceData(data.steps || []);
      setSelectedSequence(name);
    } catch (error) {
      console.error('Error fetching sequence:', error);
    }
  };

  const saveSequence = async () => {
    if (!selectedSequence) return;
    
    setSaving(true);
    try {
      const res = await fetch(`/api/sequences/${selectedSequence}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ steps: sequenceData }),
      });
      
      if (res.ok) {
        alert('Sequence saved!');
        setEditingStep(null);
      } else {
        alert('Failed to save sequence');
      }
    } catch (error) {
      alert('Failed to save sequence');
    } finally {
      setSaving(false);
    }
  };

  const createSequence = async () => {
    const name = prompt('Enter sequence name (e.g., "followup"):');
    if (!name) return;
    
    try {
      const res = await fetch('/api/sequences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      
      if (res.ok) {
        fetchSequences();
        fetchSequence(name);
      }
    } catch (error) {
      alert('Failed to create sequence');
    }
  };

  const updateStep = (index: number, field: keyof SequenceStep, value: string | number) => {
    const newData = [...sequenceData];
    newData[index] = { ...newData[index], [field]: value };
    setSequenceData(newData);
  };

  const addStep = () => {
    const newStep: SequenceStep = {
      step: sequenceData.length,
      subject: 'New email subject',
      delay_hours: 48,
      body: '<p>Hi {{name}},</p><p>Your message here.</p>',
    };
    setSequenceData([...sequenceData, newStep]);
    setEditingStep(sequenceData.length);
  };

  const removeStep = (index: number) => {
    if (!confirm('Remove this step?')) return;
    const newData = sequenceData.filter((_, i) => i !== index).map((step, i) => ({
      ...step,
      step: i,
    }));
    setSequenceData(newData);
  };

  useEffect(() => {
    fetchSequences();
  }, []);

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Email Sequences</h1>
          <p className="text-gray-500 mt-1">Manage your multi-step email campaigns</p>
        </div>
        <Button onClick={createSequence}>
          <Plus className="w-4 h-4 mr-2" />
          New Sequence
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Sequences List */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
              <h2 className="font-medium text-gray-900">Sequences</h2>
            </div>
            <div className="divide-y divide-gray-200">
              {loading ? (
                <div className="p-4 text-center text-gray-500">Loading...</div>
              ) : sequences.length === 0 ? (
                <div className="p-4 text-center text-gray-500">No sequences yet</div>
              ) : (
                sequences.map((seq) => (
                  <button
                    key={seq}
                    onClick={() => fetchSequence(seq)}
                    className={`w-full px-4 py-3 text-left text-sm transition-colors ${
                      selectedSequence === seq
                        ? 'bg-brand-50 text-brand-700 font-medium'
                        : 'hover:bg-gray-50 text-gray-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4" />
                      {seq}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Sequence Editor */}
        <div className="lg:col-span-3">
          {selectedSequence ? (
            <div className="bg-white rounded-xl border border-gray-200">
              {/* Editor Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900">
                  {selectedSequence}
                </h2>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" onClick={addStep}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add Step
                  </Button>
                  <Button onClick={saveSequence} loading={saving}>
                    <Save className="w-4 h-4 mr-2" />
                    Save
                  </Button>
                </div>
              </div>

              {/* Steps */}
              <div className="p-6 space-y-4">
                {sequenceData.map((step, index) => (
                  <div
                    key={index}
                    className={`border rounded-lg transition-colors ${
                      editingStep === index
                        ? 'border-brand-500 ring-2 ring-brand-100'
                        : 'border-gray-200'
                    }`}
                  >
                    {/* Step Header */}
                    <div className="flex items-center justify-between px-4 py-3 bg-gray-50 rounded-t-lg border-b border-gray-200">
                      <div className="flex items-center gap-3">
                        <span className="flex items-center justify-center w-6 h-6 bg-brand-600 text-white text-xs font-bold rounded-full">
                          {step.step + 1}
                        </span>
                        <div className="flex items-center gap-2 text-sm text-gray-500">
                          <Clock className="w-4 h-4" />
                          {step.delay_hours === 0 ? 'Immediate' : `${step.delay_hours}h delay`}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setEditingStep(editingStep === index ? null : index)}
                          className="p-1.5 text-gray-400 hover:text-brand-600 transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => removeStep(index)}
                          className="p-1.5 text-gray-400 hover:text-red-600 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Step Content */}
                    <div className="p-4">
                      {editingStep === index ? (
                        <div className="space-y-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Subject
                            </label>
                            <input
                              type="text"
                              value={step.subject}
                              onChange={(e) => updateStep(index, 'subject', e.target.value)}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Delay (hours)
                            </label>
                            <input
                              type="number"
                              value={step.delay_hours}
                              onChange={(e) => updateStep(index, 'delay_hours', parseInt(e.target.value))}
                              className="w-32 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Body (HTML)
                            </label>
                            <textarea
                              value={step.body}
                              onChange={(e) => updateStep(index, 'body', e.target.value)}
                              rows={6}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
                            />
                          </div>
                          <div className="text-xs text-gray-500">
                            Variables: {'{{name}}'}, {'{{company}}'}, {'{{email}}'}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <p className="font-medium text-gray-900">{step.subject}</p>
                          <div 
                            className="mt-2 text-sm text-gray-600 prose prose-sm max-w-none"
                            dangerouslySetInnerHTML={{ __html: step.body }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
              <Mail className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900">Select a sequence</h3>
              <p className="text-gray-500 mt-1">Choose a sequence from the list to edit</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


