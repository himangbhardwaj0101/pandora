// Hugeicons (the preset's icon library), wrapped so each icon is one component.
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Add01Icon, ArrowDown01Icon, ArrowLeft01Icon, ArrowRight01Icon, ArrowUpRight01Icon, Tick02Icon, Cancel01Icon,
  Delete02Icon, Download04Icon, FilterHorizontalIcon, LinkSquare02Icon, Copy01Icon, Folder01Icon, GridViewIcon,
  Link01Icon, MoreHorizontalIcon, PencilEdit02Icon, Search01Icon, SentIcon, Upload04Icon, PaintBoardIcon,
  ContrastIcon, DashboardSquare01Icon, Image01Icon, Loading03Icon, RefreshIcon, Scissor01Icon, Download01Icon, PinIcon, ViewOffSlashIcon, Logout03Icon, TextIcon, ChartIncreaseIcon, Globe02Icon, Layers01Icon, Settings02Icon, PowerIcon, LockIcon, ArrowShrink02Icon,
  KeyboardIcon as KbIcon, FileZipIcon, WifiOff01Icon, FolderSearchIcon, FolderOpenIcon, RotateClockwiseIcon, InformationCircleIcon, FolderAddIcon, CheckListIcon, DeletePutBackIcon, Clock01Icon, Delete04Icon, PlayIcon as PlayI, Undo02Icon, ArrowMoveDownRightIcon,
  Note01Icon, ViewIcon, PanelLeftCloseIcon, PanelLeftOpenIcon,
  ArrowLeft02Icon, ArrowUp02Icon, ArrowDown02Icon, SourceCodeIcon, CircleIcon as RoundIcon, DragDropVerticalIcon, PanelRightIcon, CopyPlusIcon, PreferenceHorizontalIcon, PinOffIcon as HugePinOffIcon, CommentAdd01Icon, ClipboardIcon as ClipIcon,
} from '@hugeicons/core-free-icons';

type P = { className?: string; style?: React.CSSProperties };
const make = (icon: typeof Add01Icon) => (p: P) => <HugeiconsIcon icon={icon} strokeWidth={2} aria-hidden {...p} />;

export const AddIcon = make(Add01Icon);
export const ChevronDownIcon = make(ArrowDown01Icon);
export const ChevronLeftIcon = make(ArrowLeft01Icon);
export const ChevronRightIcon = make(ArrowRight01Icon);
export const ArrowUpRightIcon = make(ArrowUpRight01Icon);
export const CheckIcon = make(Tick02Icon);
export const CloseIcon = make(Cancel01Icon);
export const DeleteIcon = make(Delete02Icon);
export const RestoreIcon = make(DeletePutBackIcon);
export const UndoIcon = make(Undo02Icon);
export const ResetPositionIcon = make(ArrowMoveDownRightIcon);
export const TimerIcon = make(Clock01Icon);
export const DeleteForeverIcon = make(Delete04Icon);
export const DownloadIcon = make(Download04Icon);
export const DropIcon = make(Download01Icon);
export const FiltersIcon = make(FilterHorizontalIcon);
export const ExternalIcon = make(LinkSquare02Icon);
export const CopyIcon = make(Copy01Icon);
export const FolderIcon = make(Folder01Icon);
export const GridIcon = make(GridViewIcon);
export const LinkIcon = make(Link01Icon);
export const MoreIcon = make(MoreHorizontalIcon);
export const EditIcon = make(PencilEdit02Icon);
export const SearchIcon = make(Search01Icon);
export const SendIcon = make(SentIcon);
export const UploadIcon = make(Upload04Icon);
export const PaletteIcon = make(PaintBoardIcon);
export const ThemeIcon = make(ContrastIcon);
export const AppsIcon = make(DashboardSquare01Icon);
export const ImageIcon = make(Image01Icon);
export const SpinnerIcon = make(Loading03Icon);
export const RetryIcon = make(RefreshIcon);
export const SnipIcon = make(Scissor01Icon);
export const PinTopIcon = make(PinIcon);
export const HideIcon = make(ViewOffSlashIcon);
export const MinimizeIcon = make(ArrowShrink02Icon);
export const QuitIcon = make(Logout03Icon);
export const TextInIcon = make(TextIcon);
export const TrendIcon = make(ChartIncreaseIcon);
export const GlobeIcon = make(Globe02Icon);
export const StackIcon = make(Layers01Icon);
export const SettingsIcon = make(Settings02Icon);
export const PowerOnIcon = make(PowerIcon);
export const PadlockIcon = make(LockIcon);
export const KeyboardIcon = make(KbIcon);
export const ZipIcon = make(FileZipIcon);
export const OfflineIcon = make(WifiOff01Icon);
export const LocateIcon = make(FolderSearchIcon);
export const FolderOpenIcon2 = make(FolderOpenIcon);
export const RestartIcon = make(RotateClockwiseIcon);
export const InfoIcon = make(InformationCircleIcon);
export const NewFolderIcon = make(FolderAddIcon);
export const SelectIcon = make(CheckListIcon);
export const PlayIcon = make(PlayI);

// notes and masking
export const NoteIcon = make(Note01Icon);
export const ShowIcon = make(ViewIcon);

// the sidebar's fold button
export const SidebarHideIcon = make(PanelLeftCloseIcon);
export const SidebarShowIcon = make(PanelLeftOpenIcon);
// masked saves use PadlockIcon (closed) and HideIcon

// notes: what a note holds, and the page it opens on
export const BackIcon = make(ArrowLeft02Icon);
export const ArrowUpIcon = make(ArrowUp02Icon);
export const CommentIcon = make(CommentAdd01Icon);
export { PinTopIcon as PinIcon };
export const UnpinIcon = make(HugePinOffIcon);
export const CustomizeIcon = make(PreferenceHorizontalIcon);
export const ClipboardIcon = make(ClipIcon);
export const UpIcon = make(ArrowUp02Icon);
export const DownIcon = make(ArrowDown02Icon);
export const CodeIcon = make(SourceCodeIcon);
export const OpenTicksIcon = make(RoundIcon);
export const GripIcon = make(DragDropVerticalIcon);
export const DetailsIcon = make(PanelRightIcon);
export const DuplicateIcon = make(CopyPlusIcon);
