import { PageContainer } from '@ant-design/pro-components';
import { useModel } from '@umijs/max';
import DeviceConnection from '@/components/Tm003Panel/DeviceConnection';

export default function HardwareDevices() {
  const session = useModel('tm003');
  return (
    <PageContainer title="硬件设备">
      <DeviceConnection session={session} />
    </PageContainer>
  );
}
