import { useState } from 'react';
import { SuppliersTab } from '../people/SuppliersTab';
import { Tabs, type TabItem } from '../ui';
import { PurchasesPanel } from './PurchasesPanel';

export function PurchasesAndSuppliersHub() {
  const [subTab, setSubTab] = useState('pedidos_compras');

  const tabs: TabItem[] = [
    {
      id: 'pedidos_compras',
      label: 'Pedidos, NF-e e Lista Agrupada',
      content: <PurchasesPanel />,
    },
    {
      id: 'fornecedores',
      label: 'Fornecedores e Parceiros',
      content: <SuppliersTab />,
    },
  ];

  return <Tabs items={tabs} activeId={subTab} onChange={setSubTab} fillViewport />;
}
