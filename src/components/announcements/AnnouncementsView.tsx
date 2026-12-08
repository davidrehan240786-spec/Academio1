import React, { useState, useMemo } from 'react';
import {
  IconSpeakerphone as Megaphone,
  IconPlus as Plus,
  IconTrash as Trash2,
  IconSearch as Search,
  IconFilter as Filter,
  IconCalendar as Calendar,
  IconUser as User,
  IconAlertCircle as AlertCircle,
  IconRefresh as RefreshCw,
  IconFileText as FileText,
  IconX as X,
  IconCircleCheck as CheckCircle2,
  IconTag as Tag,
  IconShield as Shield,
  IconStack2 as Layers,
  IconSparkles as Sparkles,
} from '@tabler/icons-react';
import { useApp } from '../../context/AppContext';
import { Announcement } from '../../types/academic';

interface AnnouncementsViewProps {
  onBack?: () => void;
}

export const AnnouncementsView: React.FC<AnnouncementsViewProps> = ({ onBack }) => {
  const {
    currentRole,
    currentUser,
    announcements,
    announcementsLoading,
    announcementsError,
    fetchAnnouncements,
    createAnnouncement,
    deleteAnnouncement,
    classes,
    subjects,
    teacherClassrooms,
    teacherCourses,
    showToast,
  } = useApp();

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedPriority, setSelectedPriority] = useState<string>('all');
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<Announcement['category']>('Circular');
  const [priority, setPriority] = useState<Announcement['priority']>('normal');
  const [targetRole, setTargetRole] = useState<Announcement['targetRole']>('all');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Permission flags
  const canPublish = currentRole === 'admin' || currentRole === 'class_teacher' || currentRole === 'teacher';
  const isAdmin = currentRole === 'admin';
  const isClassTeacher = currentRole === 'class_teacher';
  const isSubjectTeacher = currentRole === 'teacher';

  // Compute available classrooms for publishing
  const availableClassrooms = useMemo(() => {
    if (isAdmin) return classes;
    if (isClassTeacher) {
      // Classes where current user is assigned class teacher
      return classes.filter(
        (c) =>
          teacherClassrooms.some((tc) => tc.id === c.id) ||
          c.classTeacherName === currentUser?.profile?.display_name
      );
    }
    if (isSubjectTeacher) {
      return classes.filter((c) =>
        teacherCourses.some((course) => course.classId === c.id)
      );
    }
    return [];
  }, [isAdmin, isClassTeacher, isSubjectTeacher, classes, teacherClassrooms, teacherCourses, currentUser]);

  // Compute available subjects for selected class (for subject teacher)
  const availableSubjects = useMemo(() => {
    if (!selectedClassId) return subjects;
    if (isSubjectTeacher) {
      const allowedSubjectIds = teacherCourses
        .filter((c) => c.classId === selectedClassId)
        .map((c) => c.subjectId);
      return subjects.filter((s) => allowedSubjectIds.includes(s.id));
    }
    return subjects;
  }, [selectedClassId, isSubjectTeacher, teacherCourses, subjects]);

  // Filtered announcements
  const filteredAnnouncements = useMemo(() => {
    return announcements.filter((ann) => {
      const matchesSearch =
        searchQuery.trim() === '' ||
        ann.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ann.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ann.authorName.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory =
        selectedCategory === 'all' || ann.category === selectedCategory;

      const matchesPriority =
        selectedPriority === 'all' || ann.priority === selectedPriority;

      return matchesSearch && matchesCategory && matchesPriority;
    });
  }, [announcements, searchQuery, selectedCategory, selectedPriority]);

  const handleOpenPublish = () => {
    setTitle('');
    setContent('');
    setCategory('Circular');
    setPriority('normal');
    setTargetRole('all');
    if (isClassTeacher && availableClassrooms.length > 0) {
      setSelectedClassId(availableClassrooms[0].id);
    } else {
      setSelectedClassId('');
    }
    setSelectedSubjectId('');
    setIsPublishModalOpen(true);
  };

  const handlePublishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      showToast('Please provide both a title and notice content.', 'warning');
      return;
    }

    if (isClassTeacher && !selectedClassId && availableClassrooms.length > 0) {
      showToast('Please select the assigned classroom for this notice.', 'warning');
      return;
    }

    if (isSubjectTeacher && (!selectedClassId || !selectedSubjectId)) {
      showToast('Please select both classroom and subject for this notice.', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const authorRoleLabel =
        currentRole === 'admin'
          ? 'admin'
          : currentRole === 'class_teacher'
          ? 'class_teacher'
          : 'subject_teacher';

      const success = await createAnnouncement({
        title: title.trim(),
        content: content.trim(),
        category,
        priority,
        targetRole,
        collegeId: selectedClassId ? (currentUser?.profile?.college || undefined) : 'all',
        classroomId: selectedClassId || undefined,
        subjectId: selectedSubjectId || undefined,
        authorName: currentUser?.profile?.display_name || (isAdmin ? 'Admin' : 'Faculty'),
        authorRole: authorRoleLabel,
        date: new Date().toISOString().split('T')[0],
      });

      if (success) {
        setTitle('');
        setContent('');
        setCategory('General Notice');
        setPriority('Normal');
        setIsPublishModalOpen(false);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this announcement? This action is permanent.')) {
      return;
    }
    setDeletingId(id);
    try {
      await deleteAnnouncement(id);
    } finally {
      setDeletingId(null);
    }
  };

  const getPriorityBadge = (p: Announcement['priority']) => {
    switch (p) {
      case 'urgent':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'high':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'normal':
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const getCategoryBadge = (c: Announcement['category']) => {
    switch (c) {
      case 'Circular':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'Exam':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'Academic':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'General':
      default:
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
  };

  return (
    <div className="h-full flex flex-col p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6 animate-in fade-in">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl border border-blue-100 shadow-2xs">
              <Megaphone size={20} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Announcements & Circulars
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium">
                Official institutional bulletins, exam schedules, and academic updates.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => fetchAnnouncements()}
            disabled={announcementsLoading}
            className="p-2 sm:px-3 sm:py-2 bg-white border border-slate-200 hover:border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-1.5 shadow-2xs disabled:opacity-60"
            title="Refresh announcements"
          >
            <RefreshCw size={14} className={announcementsLoading ? 'animate-spin text-blue-600' : ''} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {canPublish && (
            <button
              onClick={handleOpenPublish}
              className="flex-1 sm:flex-none px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs hover:shadow transition-all flex items-center justify-center gap-1.5"
            >
              <Plus size={16} />
              <span>
                {isAdmin
                  ? 'Publish Circular'
                  : isClassTeacher
                  ? 'Publish Class Notice'
                  : 'Publish Subject Notice'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Error Banner */}
      {announcementsError && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="text-rose-600 shrink-0" />
            <span>
              <strong>Notice:</strong> {announcementsError} (If table is newly migrated, please verify schema on cloud).
            </span>
          </div>
          <button
            onClick={() => fetchAnnouncements()}
            className="px-2.5 py-1 bg-white border border-rose-200 rounded-lg text-rose-700 font-bold hover:bg-rose-100 transition-colors shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search notices by title, content, or author..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500 transition-all font-medium placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Category Filter */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            {['all', 'Circular', 'Exam', 'Academic', 'General'].map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-900 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'all' ? 'All' : cat}
              </button>
            ))}
          </div>

          {/* Priority Select */}
          <select
            value={selectedPriority}
            onChange={(e) => setSelectedPriority(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-bold border border-slate-200 rounded-xl bg-white text-slate-700 focus:outline-none focus:border-blue-500"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
          </select>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 space-y-3.5">
        {/* Loading State */}
        {announcementsLoading && announcements.length === 0 && (
          <div className="p-12 text-center bg-white rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col items-center justify-center space-y-3">
            <RefreshCw size={28} className="animate-spin text-blue-600" />
            <p className="text-sm font-bold text-slate-700">Loading announcements from cloud...</p>
            <p className="text-xs text-slate-400">Verifying role and classroom visibility boundaries.</p>
          </div>
        )}

        {/* Empty State */}
        {!announcementsLoading && filteredAnnouncements.length === 0 && (
          <div className="p-12 text-center bg-white rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col items-center justify-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-1">
              <Megaphone size={24} />
            </div>
            <h3 className="text-base font-bold text-slate-800">No Announcements Found</h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md">
              {searchQuery || selectedCategory !== 'all' || selectedPriority !== 'all'
                ? 'No circulars match your current filter criteria. Try adjusting the search or category filters.'
                : 'There are currently no circulars or notices posted for your role. New institutional announcements will appear here.'}
            </p>
            {canPublish && (
              <button
                onClick={handleOpenPublish}
                className="mt-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition-colors shadow-2xs"
              >
                Publish New Notice
              </button>
            )}
          </div>
        )}

        {/* Announcements Feed */}
        {filteredAnnouncements.map((ann) => {
          const canDelete =
            isAdmin ||
            (currentUser?.id && ann.authorId && ann.authorId === currentUser.id);

          return (
            <div
              key={ann.id}
              className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200/90 hover:border-slate-300 transition-all shadow-2xs hover:shadow-xs flex flex-col space-y-3 group"
            >
              {/* Card Header: Badges & Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-[10px] sm:text-xs font-extrabold uppercase px-2 py-0.5 rounded-full border ${getPriorityBadge(
                      ann.priority
                    )}`}
                  >
                    {ann.priority}
                  </span>

                  <span
                    className={`text-[10px] sm:text-xs font-extrabold px-2 py-0.5 rounded-full border ${getCategoryBadge(
                      ann.category
                    )}`}
                  >
                    {ann.category}
                  </span>

                  {ann.targetRole !== 'all' && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 capitalize">
                      Target: {ann.targetRole.replace('_', ' ')}
                    </span>
                  )}

                  {ann.classroomId && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                      <Layers size={10} /> Class Scoped
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="flex items-center gap-1 font-medium">
                    <Calendar size={12} />
                    {ann.date || ann.createdAt?.split('T')[0]}
                  </span>

                  {canDelete && (
                    <button
                      onClick={() => handleDelete(ann.id)}
                      disabled={deletingId === ann.id}
                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors ml-1"
                      title="Delete Announcement"
                    >
                      <Trash2 size={14} className={deletingId === ann.id ? 'animate-spin' : ''} />
                    </button>
                  )}
                </div>
              </div>

              {/* Title & Content */}
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors mb-1.5">
                  {ann.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 font-normal leading-relaxed whitespace-pre-wrap">
                  {ann.content}
                </p>
              </div>

              {/* Author & Footer */}
              <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between text-[11px] text-slate-500 gap-2">
                <div className="flex items-center gap-1.5 font-medium">
                  <div className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-[10px]">
                    <User size={10} />
                  </div>
                  <span>
                    Posted by <strong className="text-slate-700">{ann.authorName}</strong> ({ann.authorRole})
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Publish Modal */}
      {isPublishModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-100 max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                  <Megaphone size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {isAdmin
                      ? 'Publish Institutional Circular'
                      : isClassTeacher
                      ? 'Publish Classroom Notice'
                      : 'Publish Subject Notice'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Broadcast an announcement to authenticated users under verified RLS.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsPublishModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handlePublishSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Title / Subject *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Schedule for CIE-2 and Attendance Eligibility"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-bold"
                  >
                    <option value="Circular">Circular</option>
                    <option value="Exam">Exam</option>
                    <option value="Academic">Academic</option>
                    <option value="General">General</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Priority *
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-bold"
                  >
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              {/* Target Audience (Admin only) */}
              {isAdmin && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Target Audience
                  </label>
                  <select
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-semibold"
                  >
                    <option value="all">All (Students & Faculty)</option>
                    <option value="students">Students Only</option>
                    <option value="teachers">All Teachers</option>
                    <option value="class_teachers">Class Teachers Only</option>
                  </select>
                </div>
              )}

              {/* Classroom Scope Selection (Class Teacher & Subject Teacher) */}
              {(isClassTeacher || isSubjectTeacher) && availableClassrooms.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Assigned Classroom *
                  </label>
                  <select
                    required
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-semibold"
                  >
                    <option value="" disabled>Select Classroom</option>
                    {availableClassrooms.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.semester} Sem {c.section})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Subject Scope Selection (Subject Teacher) */}
              {isSubjectTeacher && selectedClassId && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Subject Course *
                  </label>
                  <select
                    required
                    value={selectedSubjectId}
                    onChange={(e) => setSelectedSubjectId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-semibold"
                  >
                    <option value="" disabled>Select Subject</option>
                    {availableSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} - {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Notice Details / Content *
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="Provide detailed information regarding the announcement, guidelines, dates..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full p-2.5 text-xs sm:text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-medium"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsPublishModalOpen(false)}
                  disabled={isSubmitting}
                  className="px-3.5 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Publishing...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={14} />
                      <span>Publish Notice</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

