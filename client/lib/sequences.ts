/**
 * Sequence file management
 */

import fs from 'fs';
import path from 'path';

const SEQUENCES_DIR = path.join(process.cwd(), '..', 'sequences');

export interface SequenceStep {
  step: number;
  subject: string;
  delay_hours: number;
  body: string;
}

export interface Sequence {
  name: string;
  steps: SequenceStep[];
}

export function getSequenceList(): string[] {
  if (!fs.existsSync(SEQUENCES_DIR)) {
    fs.mkdirSync(SEQUENCES_DIR, { recursive: true });
    return [];
  }
  
  const files = fs.readdirSync(SEQUENCES_DIR);
  return files
    .filter(f => f.endsWith('.json'))
    .map(f => f.replace('.json', ''));
}

export function getSequence(name: string): Sequence | null {
  const filePath = path.join(SEQUENCES_DIR, `${name}.json`);
  
  if (!fs.existsSync(filePath)) {
    return null;
  }
  
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const steps = JSON.parse(content) as SequenceStep[];
    return { name, steps };
  } catch (error) {
    console.error(`Error reading sequence ${name}:`, error);
    return null;
  }
}

export function saveSequence(name: string, steps: SequenceStep[]): void {
  if (!fs.existsSync(SEQUENCES_DIR)) {
    fs.mkdirSync(SEQUENCES_DIR, { recursive: true });
  }
  
  const filePath = path.join(SEQUENCES_DIR, `${name}.json`);
  fs.writeFileSync(filePath, JSON.stringify(steps, null, 2), 'utf8');
}

export function deleteSequence(name: string): boolean {
  const filePath = path.join(SEQUENCES_DIR, `${name}.json`);
  
  if (!fs.existsSync(filePath)) {
    return false;
  }
  
  fs.unlinkSync(filePath);
  return true;
}

export function createSequence(name: string): Sequence {
  const defaultSteps: SequenceStep[] = [
    {
      step: 0,
      subject: 'Hello from our team',
      delay_hours: 0,
      body: '<p>Hi {{name}},</p><p>Your message here.</p>'
    }
  ];
  
  saveSequence(name, defaultSteps);
  return { name, steps: defaultSteps };
}


