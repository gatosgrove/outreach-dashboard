interface StatusBadgeProps {
  status: string;
}

const statusStyles: Record<string, string> = {
  uncontacted: 'bg-gray-100 text-gray-800',
  sent: 'bg-blue-100 text-blue-800',
  replied: 'bg-green-100 text-green-800',
  exhausted: 'bg-yellow-100 text-yellow-800',
  error: 'bg-red-100 text-red-800',
  converted: 'bg-purple-100 text-purple-800',
  unsubscribed: 'bg-orange-100 text-orange-800'
};

export default function StatusBadge({ status }: StatusBadgeProps) {
  const style = statusStyles[status] || 'bg-gray-100 text-gray-800';
  
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${style}`}>
      {status}
    </span>
  );
}


