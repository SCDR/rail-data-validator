import DeviceConnection from '@/components/Tm003Panel/DeviceConnection';
import { useTm003Session } from '@/models/tm003';

export default function Tm003DevPage() {
  const session = useTm003Session('mock');
  return (
    <main style={{ maxWidth: 608, margin: '40px auto', padding: '0 16px' }}>
      <h1 style={{ marginBottom: 16, fontSize: 24 }}>TM003 通信联调</h1>
      <DeviceConnection session={session} />
    </main>
  );
}
