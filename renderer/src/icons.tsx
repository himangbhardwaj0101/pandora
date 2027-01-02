// Hugeicons (the preset's icon library), wrapped so each icon is one component.
import { HugeiconsIcon } from '@hugeicons/react';
import {
  FunnelIcon as Funnel, AiMagicIcon as AiMagic, Add01Icon, ArrowDown01Icon, ArrowLeft01Icon, ArrowRight01Icon, ArrowUpRight01Icon, Tick02Icon, Cancel01Icon,
  Delete02Icon, Download04Icon, FilterHorizontalIcon, LinkSquare02Icon, Copy01Icon, Folder01Icon, GridViewIcon,
  Link01Icon, MoreHorizontalIcon, PencilEdit02Icon, Search01Icon, SentIcon, Upload04Icon, PaintBoardIcon,
  ContrastIcon, DashboardSquare01Icon, Image01Icon, Loading03Icon, RefreshIcon, Scissor01Icon, Download01Icon, PinIcon, ViewOffSlashIcon, Logout03Icon, TextIcon, ChartIncreaseIcon, Globe02Icon, Layers01Icon, Settings02Icon, PowerIcon, LockIcon, Share01Icon, ArrowShrink02Icon,
  KeyboardIcon as KbIcon, FileZipIcon, WifiOff01Icon, FolderSearchIcon, FolderOpenIcon, RotateClockwiseIcon, InformationCircleIcon, FolderAddIcon, CheckListIcon, DeletePutBackIcon, Clock01Icon, Delete04Icon, PlayIcon as PlayI, Undo02Icon, ArrowMoveDownRightIcon,
  Sun03Icon as SunI, Moon02Icon as MoonI, Note01Icon, ViewIcon, PanelLeftCloseIcon, PanelLeftOpenIcon,
  ArrowLeft02Icon, ArrowUp02Icon, ArrowDown02Icon, SourceCodeIcon, CircleIcon as RoundIcon, DragDropVerticalIcon, PanelRightIcon, CopyPlusIcon, PreferenceHorizontalIcon, PinOffIcon as HugePinOffIcon, CommentAdd01Icon, ClipboardIcon as ClipIcon, BubblesIcon,
  HistoryIcon as History, Tag01Icon as Tag, StarIcon as Star, NoteAddIcon as NoteAdd, ScanTextIcon as ScanText, PipetteIcon as Pipette, Alert02Icon as Alert,
  PauseIcon as PauseI, MinusSignIcon, MinusSignCircleIcon, Video01Icon, MusicNote03Icon, VolumeHighIcon, VolumeOffIcon, FullScreenIcon as FullI, HeadingIcon as Head, HighlighterIcon,
  TextBoldIcon, TextItalicIcon, TextUnderlineIcon, TextStrikethroughIcon, LeftToRightListBulletIcon, LeftToRightListNumberIcon, LeftToRightBlockQuoteIcon, CodeSquareIcon, Unlink01Icon,
  ConnectIcon, Cursor02Icon, ArtboardToolIcon, TextFontIcon, CropIcon, FlipHorizontalIcon, TransparencyIcon, MagicWand01Icon, Redo02Icon as Redo, Presentation01Icon, RepeatIcon as Repeat, Camera01Icon, GroupItemsIcon as GroupI, UngroupItemsIcon, LayerBringToFrontIcon, LayerSendToBackIcon, ListViewIcon, FitToScreenIcon, ArrowMoveUpRightIcon, Route01Icon,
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
export const HeadIcon = make(Head);
export const HighlightIcon = make(HighlighterIcon);
export const BoldIcon = make(TextBoldIcon);
export const ItalicIcon = make(TextItalicIcon);
export const UnderlineIcon = make(TextUnderlineIcon);
export const StrikeIcon = make(TextStrikethroughIcon);
export const DotsIcon = make(LeftToRightListBulletIcon);
export const NumsIcon = make(LeftToRightListNumberIcon);
export const QuoteIcon = make(LeftToRightBlockQuoteIcon);
export const CodeBlockIcon = make(CodeSquareIcon);
export const UnlinkIcon = make(Unlink01Icon);
export const SpinnerIcon = make(Loading03Icon);
export const RetryIcon = make(RefreshIcon);
export const SnipIcon = make(Scissor01Icon);
export const PinTopIcon = make(PinIcon);
export const TakeOffIcon = make(MinusSignCircleIcon);
export const HideIcon = make(ViewOffSlashIcon);
export const MinimizeIcon = make(ArrowShrink02Icon);
export const QuitIcon = make(Logout03Icon);
export const TextInIcon = make(TextIcon);
export const TrendIcon = make(ChartIncreaseIcon);
export const GlobeIcon = make(Globe02Icon);
export const ShareIcon = make(Share01Icon);
export const StackIcon = make(Layers01Icon);
export const SettingsIcon = make(Settings02Icon);
export const PowerOnIcon = make(PowerIcon);
export const PadlockIcon = make(LockIcon);
export const KeyboardIcon = make(KbIcon);
export const ZipIcon = make(FileZipIcon);
export const BackupIcon = ZipIcon;
export const OfflineIcon = make(WifiOff01Icon);
export const LocateIcon = make(FolderSearchIcon);
export const FolderOpenIcon2 = make(FolderOpenIcon);
export const RestartIcon = make(RotateClockwiseIcon);
export const InfoIcon = make(InformationCircleIcon);
export const NewFolderIcon = make(FolderAddIcon);
export const SelectIcon = make(CheckListIcon);
export const PlayIcon = make(PlayI);
export const PauseIcon = make(PauseI);
export const VideoIcon = make(Video01Icon);
export const SoundIcon = make(MusicNote03Icon);
export const VolumeIcon = make(VolumeHighIcon);
export const MuteIcon = make(VolumeOffIcon);
export const ExpandIcon = make(FullI);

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

// A shelf, which Hugeicons has no clear 16 px icon for, drawn from its own frame (24 grid, round ends).
const line = { stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round', strokeWidth: '1.5' } as const;
const part = (d: string, key: string): [string, Record<string, string>] => ['path', { d, ...line, key }];
export const ShelfIcon = make([
  part('M13 3H11C7.22876 3 5.34315 3 4.17157 4.17157C3 5.34315 3 7.22876 3 11V13C3 16.7712 3 18.6569 4.17157 19.8284C5.34315 21 7.22876 21 11 21H13C16.7712 21 18.6569 21 19.8284 19.8284C21 18.6569 21 16.7712 21 13V11C21 7.22876 21 5.34315 19.8284 4.17157C18.6569 3 16.7712 3 13 3Z', '0'),
  part('M3 14H21', '1'), part('M8 14V8M16 14L13 8', '2'),
] as unknown as typeof Add01Icon);
export const BubbleIcon = make(BubblesIcon);

// the Shelf's own buttons
export const HistoryIcon = make(History);
export const TagIcon = make(Tag);
export const FunnelIcon = make(Funnel);
export const AiIcon = make(AiMagic);
export const MinusIcon = make(MinusSignIcon);
export const StarIcon = make(Star);
export const NewNoteIcon = make(NoteAdd);
export const GrabTextIcon = make(ScanText);
export const PipetteIcon = make(Pipette);
export const AlertIcon = make(Alert);
export const SunIcon = make(SunI);
export const MoonIcon = make(MoonI);
// A lamp with a pull cord, drawn the same way: Hugeicons' lamp shade, plus the cord and its bead.
export const PullCordIcon = make([
  part('M9 7C5.68629 7 3 9.68629 3 13L15 13C15 9.68629 12.3137 7 9 7Z', '0'), part('M6 13C6 14.6569 7.34315 16 9 16C10.6569 16 12 14.6569 12 13', '1'),
  part('M2 13H16', '2'), part('M9 7V2', '3'), part('M20 2V17', '4'), part('M20 17A2 2 0 1 1 20 21A2 2 0 1 1 20 17', '5'),
] as unknown as typeof Add01Icon);

// boards
export const PointerIcon = make(Cursor02Icon);
export const FrameToolIcon = make(ArtboardToolIcon);
export const TextToolIcon = make(TextFontIcon);
export const ArrowToolIcon = make(ArrowMoveUpRightIcon);
export const CropToolIcon = make(CropIcon);
export const FlipIcon = make(FlipHorizontalIcon);
export const FadeIcon = make(TransparencyIcon);
export const TidyIcon = make(MagicWand01Icon);
export const RedoIcon = make(Redo);
export const PresentIcon = make(Presentation01Icon);
export const LoopIcon = make(Repeat);
export const StillIcon = make(Camera01Icon);
export const GroupIcon = make(GroupI);
export const UngroupIcon = make(UngroupItemsIcon);
export const FrontIcon = make(LayerBringToFrontIcon);
export const ToBackIcon = make(LayerSendToBackIcon);
export const OutlineIcon = make(ListViewIcon);
export const FitIcon = make(FitToScreenIcon);
export const CurveIcon = make(Route01Icon);
export const AiAppsIcon = make(ConnectIcon);
export const BoardIcon = make(PaintBoardIcon);
