import {
  ArrowBack,
  ArrowForward,
  CheckCircle,
  Clear,
  Close,
  ContactPhone,
  Description,
  School,
  Search,
  SwapHoriz,
  Warning,
} from '@mui/icons-material';
import {
  Alert,
  Avatar,
  alpha,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Virtuoso } from 'react-virtuoso';
import { ZodError } from 'zod';
import { formatZodError, tradeSchema } from '../../db/validation';
import { EmptyState } from '../components/EmptyState';
import { TradingSkeleton } from '../components/trading/TradingSkeleton';
import { useAuthContext } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatApiErrorDetails } from '../services/apiClient';
import { getSemesterData, getSemesters } from '../services/coursesApi';
import { searchTradeIndex } from '../services/search';
import {
  createTrade,
  deleteTrade,
  getTrades as fetchTrades,
  updateTrade,
} from '../services/tradesApi';
import type { Course, Section, TradePost } from '../types';
import { hapticError, hapticSuccess } from '../utils/haptics';
import { hasSectionConflict } from '../utils/schedule';
import { timeAgo } from '../utils/timeAgo';

interface TradeConflict {
  type: 'offered' | 'wanted';
  sectionNumber: string;
  conflictingCourseCode: string;
  conflictingSectionNumber: string;
}

const TradeCard = memo(function TradeCard({
  trade,
  onUpdate,
  onDelete,
  onEdit,
  onContact,
  conflicts,
  highlighted = false,
}: {
  trade: TradePost;
  onUpdate: (id: string, updates: Partial<TradePost>) => void;
  onDelete: (id: string) => void;
  onEdit: (trade: TradePost) => void;
  onContact: (phone: string) => void;
  conflicts: TradeConflict[];
  highlighted?: boolean;
}) {
  const { user } = useAuthContext();
  const isOwner = user && trade.auth0UserId === user.id;
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const theme = useTheme();

  const statusConfig = {
    open: { color: 'success' as const, icon: <CheckCircle fontSize="small" /> },
    filled: { color: 'info' as const, icon: <CheckCircle fontSize="small" /> },
    cancelled: { color: 'default' as const, icon: <Close fontSize="small" /> },
  };

  return (
    <Card
      variant="outlined"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      sx={{
        transition: 'transform 0.2s ease',
        transform: isHovered ? 'translateY(-2px)' : 'translateY(0)',
        opacity: trade.status === 'cancelled' ? 0.75 : 1,
        ...(highlighted
          ? {
              boxShadow: `0 0 0 2px ${theme.palette.secondary.main}`,
              transition: 'box-shadow 2s ease-out',
            }
          : {}),
        '&:hover .owner-actions': {
          opacity: 1,
          visibility: 'visible',
        },
        bgcolor: 'background.paper',
      }}
    >
      <CardContent>
        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            justifyContent: 'space-between',
            mb: 2,
          }}
        >
          <Stack
            direction="row"
            spacing={1.5}
            sx={{
              alignItems: 'center',
            }}
          >
            <Avatar
              src={trade.userAvatarUrl}
              sx={{ width: 40, height: 40, bgcolor: 'primary.main' }}
            >
              {trade.userDisplayName[0] || 'U'}
            </Avatar>
            <Box>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 600,
                }}
              >
                {trade.userDisplayName}
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  color: 'text.secondary',
                }}
              >
                {timeAgo(trade.createdAt)}
              </Typography>
            </Box>
          </Stack>
          <Chip
            size="small"
            icon={statusConfig[trade.status].icon}
            label={trade.status.charAt(0).toUpperCase() + trade.status.slice(1)}
            color={statusConfig[trade.status].color}
          />
        </Stack>

        <Box sx={{ mb: 1.5 }}>
          <Box
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              px: 1.25,
              py: 0.35,
              borderRadius: '8px',
              fontWeight: 800,
              fontSize: '0.85rem',
              letterSpacing: '0.4px',
            }}
          >
            {trade.courseCode}
          </Box>
          {trade.courseName && (
            <Typography
              variant="body2"
              sx={{
                color: 'text.secondary',
                mt: 0.5,
                fontWeight: 500,
              }}
            >
              {trade.courseName}
            </Typography>
          )}
        </Box>

        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            p: 1.25,
            borderRadius: '12px',
            bgcolor: alpha(
              theme.palette.secondary.main,
              theme.palette.mode === 'dark' ? 0.12 : 0.08,
            ),
            border: '2px solid',
            borderColor: alpha(theme.palette.secondary.main, 0.25),
            mb: 1.5,
            gap: 1,
          }}
        >
          <Box sx={{ flex: 1, textAlign: 'center' }}>
            <Typography
              variant="caption"
              sx={{
                color: 'text.secondary',
                fontWeight: 700,
                display: 'block',
                fontSize: '0.7rem',
                letterSpacing: '0.5px',
              }}
            >
              OFFERING
            </Typography>
            <Typography
              variant="subtitle2"
              sx={{ fontWeight: 800, color: 'primary.main', mt: 0.25 }}
            >
              Sec {trade.sectionOffered}
            </Typography>
          </Box>

          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 28,
              height: 28,
              borderRadius: '50%',
              bgcolor: 'background.paper',
              boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
              color: 'secondary.main',
              flexShrink: 0,
            }}
          >
            <SwapHoriz fontSize="small" />
          </Box>

          <Box sx={{ flex: 1, textAlign: 'center' }}>
            <Typography
              variant="caption"
              sx={{
                color: 'text.secondary',
                fontWeight: 600,
                display: 'block',
                fontSize: '0.7rem',
              }}
            >
              WANTS
            </Typography>
            <Typography
              variant="subtitle2"
              sx={{ fontWeight: 800, color: 'primary.main', mt: 0.25 }}
            >
              Sec {trade.sectionWanted}
            </Typography>
          </Box>
        </Box>

        {conflicts.length > 0 && (
          <Stack spacing={0.5} sx={{ mb: 1.5 }}>
            {conflicts.map((conflict) => (
              <Tooltip
                key={`${conflict.type}-${conflict.sectionNumber}-${conflict.conflictingCourseCode}-${conflict.conflictingSectionNumber}`}
                title={
                  conflict.type === 'offered'
                    ? `Your ${conflict.sectionNumber} conflicts with ${conflict.conflictingCourseCode} (${conflict.conflictingSectionNumber})`
                    : `Wanted section ${conflict.sectionNumber} conflicts with ${conflict.conflictingCourseCode} (${conflict.conflictingSectionNumber})`
                }
              >
                <Chip
                  icon={<Warning fontSize="small" />}
                  size="small"
                  label={
                    conflict.type === 'offered'
                      ? `Has: conflicts with ${conflict.conflictingCourseCode}`
                      : `Wants: conflicts with ${conflict.conflictingCourseCode}`
                  }
                  color="error"
                  variant="outlined"
                  sx={{
                    alignSelf: 'flex-start',
                    fontWeight: 500,
                  }}
                />
              </Tooltip>
            ))}
          </Stack>
        )}

        {trade.description && (
          <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
            {trade.description}
          </Typography>
        )}

        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Stack direction="row" spacing={1}>
            {!isOwner && (
              <Button
                size="small"
                variant="contained"
                color="primary"
                startIcon={<ContactPhone />}
                onClick={() => onContact(trade.contactPhone)}
              >
                Contact
              </Button>
            )}
          </Stack>
        </Stack>
      </CardContent>
      {isOwner && (
        <Box
          className="owner-actions"
          sx={{
            opacity: isHovered ? 1 : 0,
            visibility: isHovered ? 'visible' : 'hidden',
            transition: 'opacity 0.2s ease, visibility 0.2s ease',
            bgcolor: alpha(theme.palette.action.hover, 0.5),
            py: 1,
            px: 2,
            display: 'flex',
            gap: 1,
            borderTop: `1px solid ${alpha(theme.palette.divider, 0.5)}`,
          }}
        >
          <Button size="small" onClick={() => onEdit(trade)}>
            Edit
          </Button>
          {trade.status === 'open' && (
            <Button size="small" onClick={() => onUpdate(trade.id, { status: 'filled' })}>
              Mark as Filled
            </Button>
          )}
          <Button size="small" color="error" onClick={() => setConfirmDeleteOpen(true)}>
            Delete
          </Button>
        </Box>
      )}
      <Dialog open={confirmDeleteOpen} onClose={() => setConfirmDeleteOpen(false)}>
        <DialogTitle>Delete Trade?</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete this trade for {trade.courseCode}? This action cannot be
            undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDeleteOpen(false)}>Cancel</Button>
          <Button
            color="error"
            onClick={() => {
              setConfirmDeleteOpen(false);
              onDelete(trade.id);
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
});

export default function TradingPage() {
  const { user, getToken, profile } = useAuthContext();

  const [trades, setTrades] = useState<TradePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [editingTrade, setEditingTrade] = useState<TradePost | null>(null);
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [allSections, setAllSections] = useState<Section[]>([]);

  const [tradeForm, setTradeForm] = useState({
    courseCode: '',
    courseName: '',
    sectionOffered: '',
    sectionWanted: '',
    description: '',
  });

  const loadTrades = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      const result = await fetchTrades(token);
      setTrades(result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  const [searchParams] = useSearchParams();
  const deepLinkTradeId = searchParams.get('tradeId');

  const loadSemesterData = useCallback(async () => {
    try {
      const { semesters } = await getSemesters();
      if (!semesters || semesters.length === 0) return;

      const activeSemester = semesters.find((s) => s.isActive) || semesters[0];
      const { courses, sections } = await getSemesterData(activeSemester.id);
      setAllCourses(courses);
      setAllSections(sections);
    } catch (e) {
      console.error('Failed to load semester data:', e);
    }
  }, []);

  useEffect(() => {
    loadTrades();
    loadSemesterData();
  }, [loadTrades, loadSemesterData]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 150);
    return () => clearTimeout(timer);
  }, [search]);

  const handleEdit = useCallback((trade: TradePost) => {
    setEditingTrade(trade);
    setTradeForm({
      courseCode: trade.courseCode,
      courseName: trade.courseName || '',
      sectionOffered: trade.sectionOffered,
      sectionWanted: trade.sectionWanted,
      description: trade.description || '',
    });
    setDialogOpen(true);
  }, []);

  const handleSubmit = async () => {
    if (!user) return;

    setSubmitting(true);
    setFormError(null);
    try {
      const validatedData = tradeSchema.parse({
        ...tradeForm,
        courseName: tradeForm.courseName || undefined,
        description: tradeForm.description || undefined,
      });

      const token = await getToken();

      if (editingTrade) {
        await updateTrade(token, editingTrade.id, validatedData);
      } else {
        await createTrade(token, validatedData);
      }

      const successMsg = editingTrade ? 'Trade updated!' : 'Trade posted successfully!';
      setDialogOpen(false);
      setEditingTrade(null);
      setTradeForm({
        courseCode: '',
        courseName: '',
        sectionOffered: '',
        sectionWanted: '',
        description: '',
      });
      await loadTrades();
      toast.success(successMsg);
    } catch (e) {
      if (e instanceof ZodError) {
        const formatted = formatZodError(e);
        setFormError(formatted.details.map((d) => `${d.field}: ${d.message}`).join('. '));
      } else {
        setFormError(formatApiErrorDetails(e) ?? (e as Error).message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenPostTrade = useCallback(() => {
    setEditingTrade(null);
    setTradeForm({
      courseCode: '',
      courseName: '',
      sectionOffered: '',
      sectionWanted: '',
      description: '',
    });
    setFormError(null);
    setDialogOpen(true);
  }, []);

  const handleContact = useCallback(
    async (phone: string) => {
      try {
        await navigator.clipboard.writeText(phone);
        toast.success(`Copied ${phone} to clipboard — call or message to coordinate your trade.`);
      } catch {
        toast.info(`Contact phone: ${phone}`);
      }
    },
    [toast],
  );

  const handleUpdate = useCallback(
    async (id: string, updates: Partial<TradePost>) => {
      try {
        const token = await getToken();
        const updated = await updateTrade(token, id, updates);
        setTrades((prev) => prev.map((t) => (t.id === id ? updated : t)));
        toast.success('Trade updated.');
        void hapticSuccess();
      } catch (e) {
        void hapticError();
        const detail = formatApiErrorDetails(e, '\n');
        setError(detail ? `Validation failed:\n${detail}` : (e as Error).message);
      }
    },
    [getToken, toast],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      try {
        const token = await getToken();
        await deleteTrade(token, id);
        setTrades((prev) => prev.filter((t) => t.id !== id));
        toast.success('Trade deleted.');
        void hapticSuccess();
      } catch (e) {
        void hapticError();
        setError(formatApiErrorDetails(e) ?? (e as Error).message);
      }
    },
    [getToken, toast],
  );

  const selectedSections = useMemo(() => {
    if (!profile?.courseSelections || !allSections.length) return [];
    const sectionMap = new Map(allSections.map((s) => [s.id, s]));
    return Object.values(profile.courseSelections)
      .map((id) => sectionMap.get(id))
      .filter((s): s is Section => !!s);
  }, [profile?.courseSelections, allSections]);

  const tradeConflictsMap = useMemo(() => {
    const map = new Map<string, TradeConflict[]>();
    if (!selectedSections.length || !allSections.length) return map;

    const codeToCourseId = new Map<string, string>();
    for (const course of allCourses) {
      codeToCourseId.set(course.code, course.id);
    }

    const sectionsByCourseId = new Map<string, Section[]>();
    for (const section of allSections) {
      const existing = sectionsByCourseId.get(section.courseId) || [];
      existing.push(section);
      sectionsByCourseId.set(section.courseId, existing);
    }

    for (const trade of trades) {
      const conflicts: TradeConflict[] = [];
      const courseId = codeToCourseId.get(trade.courseCode);
      const courseSections = courseId ? sectionsByCourseId.get(courseId) || [] : [];

      const offeredSection = courseSections.find((s) => s.sectionNumber === trade.sectionOffered);
      const wantedSection = courseSections.find((s) => s.sectionNumber === trade.sectionWanted);

      for (const selected of selectedSections) {
        if (
          offeredSection &&
          selected.courseId !== courseId &&
          selected.id !== offeredSection.id &&
          hasSectionConflict(offeredSection, selected)
        ) {
          const selCourse = allCourses.find((c) => c.id === selected.courseId);
          conflicts.push({
            type: 'offered',
            sectionNumber: trade.sectionOffered,
            conflictingCourseCode: selCourse?.code || selected.courseId,
            conflictingSectionNumber: selected.sectionNumber,
          });
        }
        if (
          wantedSection &&
          selected.courseId !== courseId &&
          selected.id !== wantedSection.id &&
          hasSectionConflict(wantedSection, selected)
        ) {
          const selCourse = allCourses.find((c) => c.id === selected.courseId);
          conflicts.push({
            type: 'wanted',
            sectionNumber: trade.sectionWanted,
            conflictingCourseCode: selCourse?.code || selected.courseId,
            conflictingSectionNumber: selected.sectionNumber,
          });
        }
      }

      map.set(trade.id, conflicts);
    }

    return map;
  }, [trades, selectedSections, allSections, allCourses]);

  const filteredTrades = useMemo(() => {
    return searchTradeIndex(trades, debouncedSearch);
  }, [trades, debouncedSearch]);

  if (loading) return <TradingSkeleton />;

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{
          alignItems: { xs: 'flex-start', sm: 'center' },
          justifyContent: 'space-between',
          mb: 3,
        }}
      >
        <Typography variant="h4" sx={{ fontSize: { xs: '1.6rem', sm: '2rem' } }}>
          Course Trading
        </Typography>
        <Stack
          direction={{ xs: 'column-reverse', sm: 'row' }}
          spacing={1}
          sx={{ width: { xs: '100%', sm: 'auto' } }}
        >
          <Button
            variant="outlined"
            onClick={loadTrades}
            disabled={loading}
            sx={{ width: { xs: '100%', sm: 'auto' } }}
          >
            Refresh
          </Button>
          <Button
            variant="contained"
            color="primary"
            startIcon={<SwapHoriz />}
            onClick={handleOpenPostTrade}
            sx={{ width: { xs: '100%', sm: 'auto' } }}
          >
            Post Trade
          </Button>
        </Stack>
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {trades.length === 0 && !loading ? (
        <EmptyState
          icon={<SwapHoriz sx={{ fontSize: 60 }} />}
          title="No Trades Yet"
          description="Find the perfect section swap. Post your first trade."
          action={
            <Button
              variant="contained"
              color="primary"
              startIcon={<SwapHoriz />}
              onClick={handleOpenPostTrade}
            >
              Post Trade
            </Button>
          }
        />
      ) : (
        <Stack spacing={2} sx={{ flex: 1, minHeight: 0 }}>
          <TextField
            placeholder="Search trades..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            size="small"
            slotProps={{
              input: {
                startAdornment: <Search sx={{ mr: 1, color: 'text.secondary' }} />,
                endAdornment: (
                  <InputAdornment position="end">
                    {search && (
                      <Tooltip title="Clear search">
                        <IconButton
                          size="small"
                          onClick={() => setSearch('')}
                          aria-label="Clear search"
                          edge="end"
                        >
                          <Clear fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                  </InputAdornment>
                ),
              },
            }}
          />

          <Typography variant="h6">
            {filteredTrades.length} Trade{filteredTrades.length !== 1 ? 's' : ''}
          </Typography>

          {filteredTrades.length === 0 ? (
            <EmptyState
              icon={<Search sx={{ fontSize: 60 }} />}
              title="No Trades Found"
              description="Try adjusting your search or post a new trade."
            />
          ) : (
            <Virtuoso
              data={filteredTrades}
              overscan={3}
              itemContent={(_index, trade) => (
                <Box sx={{ pb: 1 }}>
                  <TradeCard
                    trade={trade}
                    conflicts={tradeConflictsMap.get(trade.id) || []}
                    onUpdate={handleUpdate}
                    onDelete={handleDelete}
                    onEdit={handleEdit}
                    onContact={handleContact}
                    highlighted={deepLinkTradeId !== null && String(trade.id) === deepLinkTradeId}
                  />
                </Box>
              )}
              style={{ height: 'calc(100vh - 320px)', minHeight: '400px' }}
            />
          )}
        </Stack>
      )}
      <Dialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditingTrade(null);
          setFormError(null);
        }}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>{editingTrade ? 'Edit Trade' : 'Post a Trade'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ mt: 1 }}>
            {formError && (
              <Alert severity="error" onClose={() => setFormError(null)}>
                {formError}
              </Alert>
            )}
            <Box>
              <Typography
                variant="subtitle2"
                color="primary"
                sx={{
                  fontWeight: 600,
                  mb: 1,
                }}
              >
                Course Details
              </Typography>
              <TextField
                label="Course Code"
                placeholder="e.g., CS 301"
                value={tradeForm.courseCode}
                onChange={(e) => setTradeForm({ ...tradeForm, courseCode: e.target.value })}
                fullWidth
                required
                slotProps={{
                  htmlInput: { maxLength: 50 },
                  formHelperText: { component: 'div' },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <School fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
                helperText={
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <span>Enter the course code (e.g., CS 301)</span>
                    <span>{tradeForm.courseCode.length}/50</span>
                  </Stack>
                }
              />
              <TextField
                label="Course Name"
                placeholder="e.g., Data Structures"
                value={tradeForm.courseName}
                onChange={(e) => setTradeForm({ ...tradeForm, courseName: e.target.value })}
                fullWidth
                sx={{ mt: 1.5 }}
                slotProps={{
                  htmlInput: { maxLength: 255 },
                  formHelperText: { component: 'div' },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <School fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
                helperText={
                  <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
                    <span>{tradeForm.courseName.length}/255</span>
                  </Stack>
                }
              />
            </Box>

            <Box>
              <Typography
                variant="subtitle2"
                color="primary"
                sx={{
                  fontWeight: 600,
                  mb: 1,
                }}
              >
                Trade Details
              </Typography>
              <Stack direction="row" spacing={2}>
                <TextField
                  label="Section You Have"
                  placeholder="e.g., A1"
                  value={tradeForm.sectionOffered}
                  onChange={(e) => setTradeForm({ ...tradeForm, sectionOffered: e.target.value })}
                  fullWidth
                  required
                  slotProps={{
                    htmlInput: { maxLength: 20 },
                    formHelperText: { component: 'div' },
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <ArrowForward fontSize="small" />
                        </InputAdornment>
                      ),
                    },
                  }}
                  helperText={
                    <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                      <span>Your section</span>
                      <span>{tradeForm.sectionOffered.length}/20</span>
                    </Stack>
                  }
                />
                <TextField
                  label="Section You Want"
                  placeholder="e.g., A2"
                  value={tradeForm.sectionWanted}
                  onChange={(e) => setTradeForm({ ...tradeForm, sectionWanted: e.target.value })}
                  fullWidth
                  required
                  slotProps={{
                    htmlInput: { maxLength: 20 },
                    formHelperText: { component: 'div' },
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <ArrowBack fontSize="small" />
                        </InputAdornment>
                      ),
                    },
                  }}
                  helperText={
                    <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                      <span>Desired section</span>
                      <span>{tradeForm.sectionWanted.length}/20</span>
                    </Stack>
                  }
                />
              </Stack>
            </Box>

            <TextField
              label="Description"
              placeholder="Any additional details about your trade..."
              value={tradeForm.description}
              onChange={(e) => setTradeForm({ ...tradeForm, description: e.target.value })}
              multiline
              rows={3}
              fullWidth
              slotProps={{
                htmlInput: { maxLength: 2000 },
                formHelperText: { component: 'div' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <Description fontSize="small" />
                    </InputAdornment>
                  ),
                },
              }}
              helperText={
                <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
                  <span>{tradeForm.description.length}/2000</span>
                </Stack>
              }
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={() => {
              setDialogOpen(false);
              setEditingTrade(null);
              setFormError(null);
            }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            variant="contained"
            disabled={
              !tradeForm.courseCode ||
              !tradeForm.sectionOffered ||
              !tradeForm.sectionWanted ||
              submitting
            }
            loading={submitting}
          >
            {editingTrade ? 'Save Changes' : 'Post Trade'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
