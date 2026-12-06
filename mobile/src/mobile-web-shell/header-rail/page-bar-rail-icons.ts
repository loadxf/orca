import {
  Check,
  ChevronLeft,
  Copy,
  Ellipsis,
  FileText,
  FolderOpen,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  History,
  Inbox,
  ListChecks,
  ListFilter,
  MessageCircle,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  RefreshCw,
  RotateCw,
  Save,
  Search,
  Settings,
  Share,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react-native'
import type { ComponentProps } from 'react'
import { NavBarSpinnerIcon, type NavBarButton } from '../../components/nav-bar/NavBarButton'
import {
  PAGE_BAR_RAIL_ICON_NAMES,
  type PageBarRailIconName
} from '../bridge/native-capabilities/bridge-page-bar-rail'

/** Each icon a page bar can hand the shell, by the name that crosses the bridge. */
export const PAGE_BAR_RAIL_ICONS: Readonly<
  Record<PageBarRailIconName, ComponentProps<typeof NavBarButton>['icon']>
> = {
  ChevronLeft,
  X,
  Ellipsis,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Pencil,
  Search,
  ListFilter,
  RefreshCw,
  RotateCw,
  History,
  GitBranch,
  GitPullRequest,
  GitMerge,
  GitCommitHorizontal,
  FolderOpen,
  FileText,
  Save,
  Share,
  Copy,
  Users,
  Inbox,
  ListChecks,
  MessageCircle,
  Sparkles,
  Settings,
  Trash2,
  Check,
  Spinner: NavBarSpinnerIcon
}

const NAMES = new Map<unknown, PageBarRailIconName>(
  PAGE_BAR_RAIL_ICON_NAMES.map((name) => [PAGE_BAR_RAIL_ICONS[name], name])
)

/** The name an icon crosses the bridge by; null for one the shell cannot draw. */
export function pageBarRailIconName(icon: unknown): PageBarRailIconName | null {
  return NAMES.get(icon) ?? null
}
