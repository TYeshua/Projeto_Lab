import {
  Bell,
  CalendarBlank,
  ChartBar,
  ChatCircleText,
  CheckCircle,
  FileText,
  Flask,
  FolderSimple,
  Gauge,
  House,
  Info,
  Notebook,
  Pulse,
  Tray,
  UserCircle,
  UsersThree,
} from '../components/icones';
import type { NomeIconeNav } from './navegacao';

const MAPA: Record<NomeIconeNav, typeof House> = {
  Bell,
  ChatCircleText,
  House,
  CalendarBlank,
  Notebook,
  FileText,
  Tray,
  UsersThree,
  Flask,
  FolderSimple,
  ChartBar,
  Gauge,
  Pulse,
  UserCircle,
  CheckCircle,
  Info,
};

export function IconeNav({ nome, size = 20 }: { nome: NomeIconeNav; size?: number }) {
  const Icone = MAPA[nome];
  return <Icone size={size} aria-hidden="true" className="shrink-0" />;
}
