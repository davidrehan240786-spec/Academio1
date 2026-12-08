import React, { useEffect, useMemo, useState } from 'react';
import {
  IconAlertCircle as AlertCircle,
  IconCircleCheck as CheckCircle2,
  IconDownload as Download,
  IconFileSpreadsheet as FileSpreadsheet,
  IconKey as KeyRound,
  IconLoader2 as Loader2,
  IconUpload as Upload,
  IconX as X,
} from '@tabler/icons-react';
import { useApp } from '../../context/AppContext';
import { buildDepartmentDropdownOptions } from '../../constants/departments';
import {
  CreatedStudentCredential,
  downloadCreatedCredentialsExcel,
  downloadFailedImportRows,
  downloadStudentImportTemplate,
  EXCEL_TEMPLATE_COLUMNS,
  FailedImportRowReport,
  parseExcelStudentFile,
  ParsedStudentImportRow,
  revalidateStudentImportRows,
} from '../../lib/excelStudentImport';
import type { ClassSection } from '../../types/academic';

interface BulkStudentImportModalProps {
  isOpen?: boolean;
  onClose?: () => void;
  inline?: boolean;
  lockedClassroom?: ClassSection | null;
  onCompleted?: () => void;
}

export const BulkStudentImportModal: React.FC<BulkStudentImportModalProps> = ({
  isOpen = true,
  onClose,
  inline = false,
  lockedClassroom = null,
  onCompleted,
}) => {
  const {
    students,
    userAccounts,
    classes,
    academicConfig,
    currentRole,
    bulkImportStudents,
    showToast,
  } = useApp();

  const canExportCredentials = currentRole === 'admin' && !lockedClassroom;

  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedStudentImportRow[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    created: number;
    skipped: number;
    failed: number;
    failedRows: FailedImportRowReport[];
    createdCredentials: CreatedStudentCredential[];
  } | null>(null);

  // Clear session-only credentials whenever modal closes or component unmounts
  useEffect(() => {
    if (!inline && !isOpen) {
      setSelectedFileName('');
      setHeaderError(null);
      setParsedRows([]);
      setImportSummary(null);
    }
  }, [inline, isOpen]);

  useEffect(() => {
    return () => {
      setImportSummary(null);
    };
  }, []);

  const canonicalDepartmentOptions = useMemo(
    () =>
      buildDepartmentDropdownOptions(academicConfig?.departments).filter(
        (d) => d !== 'Others'
      ),
    [academicConfig?.departments]
  );

  const availableClassrooms = useMemo(
    () => (lockedClassroom ? [lockedClassroom] : classes),
    [lockedClassroom, classes]
  );

  const validationContext = useMemo(
    () => ({
      classes,
      existingStudents: students,
      existingUsers: userAccounts,
      configuredDepartments: academicConfig?.departments,
      lockedClassroom,
    }),
    [classes, students, userAccounts, academicConfig?.departments, lockedClassroom]
  );

  if (!inline && !isOpen) return null;

  const resetState = () => {
    setSelectedFileName('');
    setHeaderError(null);
    setParsedRows([]);
    setImportSummary(null);
  };

  const handleClose = () => {
    resetState();
    onClose?.();
  };

  const handleFileSelected = async (file: File | undefined | null) => {
    if (!file) return;
    setIsParsing(true);
    setHeaderError(null);
    setImportSummary(null);
    setSelectedFileName(file.name);
    try {
      const result = await parseExcelStudentFile(file, validationContext);
      if (result.headerError) {
        setHeaderError(result.headerError);
        setParsedRows([]);
        showToast(result.headerError, 'error');
      } else {
        setParsedRows(result.rows);
        if (result.rows.length === 0) {
          setHeaderError('No student rows were found in the uploaded Excel sheet.');
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to read Excel workbook.';
      setHeaderError(msg);
      setParsedRows([]);
      showToast(msg, 'error');
    } finally {
      setIsParsing(false);
    }
  };

  const handleRowDepartmentFix = (rowNumber: number, canonicalDept: string) => {
    setParsedRows((prev) =>
      revalidateStudentImportRows(
        prev.map((r) =>
          r.rowNumber === rowNumber
            ? {
                ...r,
                canonicalDepartment: canonicalDept || null,
                classroomId: null,
                classroomName: null,
              }
            : r
        ),
        validationContext
      )
    );
  };

  const handleRowClassroomFix = (rowNumber: number, classroomId: string) => {
    const matched = availableClassrooms.find((c) => c.id === classroomId);
    setParsedRows((prev) =>
      revalidateStudentImportRows(
        prev.map((r) =>
          r.rowNumber === rowNumber
            ? {
                ...r,
                classroomId: matched ? matched.id : null,
                classroomName: matched ? matched.name : null,
              }
            : r
        ),
        validationContext
      )
    );
  };

  const validRows = parsedRows.filter((r) => r.isValid);
  const invalidRows = parsedRows.filter((r) => !r.isValid);

  const handleExecuteImport = async () => {
    if (validRows.length === 0) {
      showToast('No valid rows available to import.', 'error');
      return;
    }

    setIsImporting(true);
    try {
      const preSkippedFailedRows: FailedImportRowReport[] = invalidRows.map((r) => ({
        rowNumber: r.rowNumber,
        fullName: r.fullName,
        usn: r.usn,
        email: r.email,
        department: r.canonicalDepartment || r.rawDepartment,
        semester: r.semester ?? r.rawSemester,
        section: r.rawSection,
        reason: r.errors.join('; '),
      }));

      const res = await bulkImportStudents(
        validRows.map((r) => ({
          rowNumber: r.rowNumber,
          fullName: r.fullName,
          usn: r.usn,
          email: r.email,
          department: r.canonicalDepartment!,
          semester: r.semester!,
          section: r.rawSection,
          classroomId: r.classroomId!,
          classroomName: r.classroomName || undefined,
          temporaryPassword: r.temporaryPassword,
        }))
      );

      setImportSummary({
        created: res.created,
        skipped: invalidRows.length + res.skipped,
        failed: res.failed,
        failedRows: [...preSkippedFailedRows, ...res.failedRows].sort(
          (a, b) => a.rowNumber - b.rowNumber
        ),
        createdCredentials: canExportCredentials ? res.createdCredentials : [],
      });

      if (res.created > 0 && onCompleted) {
        onCompleted();
      }
    } finally {
      setIsImporting(false);
    }
  };

  const content = (
    <div className="space-y-4 text-xs">
      {/* Header / Format Guide */}
      <div className="p-3.5 bg-emerald-50/60 rounded-2xl border border-emerald-200/80 text-emerald-950 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold flex items-center gap-1.5">
            <FileSpreadsheet size={14} className="text-emerald-700" />
            Excel Format (.xlsx / .xls only — CSV not accepted)
          </span>
          <button
            type="button"
            onClick={() =>
              downloadStudentImportTemplate(
                lockedClassroom?.department ||
                  canonicalDepartmentOptions[0] ||
                  'Computer Science & Engineering (CSE)'
              )
            }
            className="text-[11px] text-emerald-800 bg-white border border-emerald-200 px-2.5 py-1 rounded-lg font-bold hover:bg-emerald-50 flex items-center gap-1 cursor-pointer"
          >
            <Download size={12} /> Download Excel Template
          </button>
        </div>
        <code className="block bg-white/90 p-2 rounded-xl text-[10.5px] font-mono text-emerald-900 overflow-x-auto border border-emerald-100">
          {EXCEL_TEMPLATE_COLUMNS.join(' | ')}
        </code>
        <p className="text-[10.5px] text-emerald-800">
          Leave <span className="font-mono font-semibold">temporary_password</span> blank to auto-generate a strong password per student.
          {lockedClassroom ? ` Scoped to ${lockedClassroom.name}.` : ''}
        </p>
      </div>

      {/* Upload Dropzone */}
      <label
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const dropped = e.dataTransfer.files?.[0];
          handleFileSelected(dropped);
        }}
        className="block p-6 border-2 border-dashed border-gray-200 rounded-2xl text-center bg-gray-50/50 hover:bg-gray-50 hover:border-gray-300 transition-colors cursor-pointer"
      >
        <input
          type="file"
          accept=".xlsx,.xls"
          className="hidden"
          onChange={(e) => {
            handleFileSelected(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {isParsing ? (
          <div className="flex items-center justify-center gap-2 text-gray-600 font-bold">
            <Loader2 size={18} className="animate-spin" />
            <span>Parsing Excel workbook...</span>
          </div>
        ) : (
          <div className="space-y-1.5">
            <Upload size={26} className="mx-auto text-gray-400" />
            <p className="font-bold text-gray-800 text-xs">
              {selectedFileName
                ? `Selected: ${selectedFileName}`
                : 'Click or drag & drop an Excel file (.xlsx or .xls)'}
            </p>
            <p className="text-[11px] text-gray-400">
              Headers are matched case-insensitively with spaces trimmed
            </p>
          </div>
        )}
      </label>

      {headerError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
          <AlertCircle size={15} className="shrink-0 mt-0.5 text-rose-600" />
          <span className="font-semibold">{headerError}</span>
        </div>
      )}

      {/* Preview & Inline Fix Table */}
      {parsedRows.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded-lg bg-gray-100 font-bold text-gray-800">
                Total: {parsedRows.length}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 font-bold text-emerald-700 border border-emerald-200">
                Valid: {validRows.length}
              </span>
              {invalidRows.length > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-rose-50 font-bold text-rose-700 border border-rose-200">
                  Needs Fix / Skipped: {invalidRows.length}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={resetState}
              className="text-[11px] font-bold text-gray-500 hover:text-black cursor-pointer"
            >
              Clear File
            </button>
          </div>

          <div className="border border-gray-200 rounded-2xl overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left text-[11px] min-w-[760px]">
              <thead className="bg-gray-100 text-gray-600 font-bold sticky top-0 z-10">
                <tr>
                  <th className="py-2 px-2.5">#</th>
                  <th className="py-2 px-2.5">Student &amp; USN</th>
                  <th className="py-2 px-2.5">Email</th>
                  <th className="py-2 px-2.5">Department</th>
                  <th className="py-2 px-2.5">Sem</th>
                  <th className="py-2 px-2.5">Classroom</th>
                  <th className="py-2 px-2.5">Password</th>
                  <th className="py-2 px-2.5">Status / Issues</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {parsedRows.map((row) => (
                  <tr
                    key={row.rowNumber}
                    className={row.isValid ? 'bg-white hover:bg-gray-50/70' : 'bg-rose-50/50'}
                  >
                    <td className="py-2 px-2.5 font-mono text-gray-500">{row.rowNumber}</td>
                    <td className="py-2 px-2.5">
                      <div className="font-bold text-gray-900">{row.fullName || '—'}</div>
                      <div className="font-mono text-[10px] text-gray-500">{row.usn || '—'}</div>
                    </td>
                    <td className="py-2 px-2.5 text-gray-700">{row.email || '—'}</td>
                    <td className="py-2 px-2.5">
                      {row.hasUnknownDepartment ? (
                        <div className="space-y-1">
                          <span className="text-[10px] text-rose-700 font-semibold block">
                            Unknown: &quot;{row.rawDepartment || 'Empty'}&quot;
                          </span>
                          <select
                            value={row.canonicalDepartment || ''}
                            onChange={(e) =>
                              handleRowDepartmentFix(row.rowNumber, e.target.value)
                            }
                            className="w-44 px-2 py-1 rounded-lg border border-rose-300 bg-white text-[10.5px] font-semibold text-gray-900"
                          >
                            <option value="">Select canonical dept...</option>
                            {canonicalDepartmentOptions.map((dept) => (
                              <option key={dept} value={dept}>
                                {dept}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <span className="font-medium text-gray-800">
                          {row.canonicalDepartment}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2.5 font-mono font-bold text-gray-800">
                      {row.semester ?? (row.rawSemester || '—')}
                    </td>
                    <td className="py-2 px-2.5">
                      {row.hasMissingClassroom ? (
                        <div className="space-y-1">
                          <span className="text-[10px] text-rose-700 font-semibold block">
                            Unmatched: &quot;{row.rawSection || 'Empty'}&quot;
                          </span>
                          <select
                            value={row.classroomId || ''}
                            onChange={(e) =>
                              handleRowClassroomFix(row.rowNumber, e.target.value)
                            }
                            className="w-40 px-2 py-1 rounded-lg border border-rose-300 bg-white text-[10.5px] font-semibold text-gray-900"
                          >
                            <option value="">Select classroom...</option>
                            {availableClassrooms.map((cls) => (
                              <option key={cls.id} value={cls.id}>
                                {cls.name} (Sem {cls.semester})
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <span className="font-semibold text-gray-800">
                          {row.classroomName}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2.5 text-[10.5px]">
                      {row.willAutoGeneratePassword ? (
                        <span className="text-blue-700 font-semibold">Auto-generated</span>
                      ) : (
                        <span className="text-gray-700 font-semibold">Provided</span>
                      )}
                    </td>
                    <td className="py-2 px-2.5">
                      {row.isValid ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                          <CheckCircle2 size={11} /> Ready
                        </span>
                      ) : (
                        <div className="space-y-0.5">
                          {row.errors.map((err, i) => (
                            <div key={i} className="text-[10px] text-rose-700 font-semibold">
                              • {err}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Final Import Summary */}
      {importSummary && (
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div
            className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-bold ${
              importSummary.created > 0 && importSummary.failed === 0 && importSummary.skipped === 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : importSummary.created > 0
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {importSummary.created > 0 ? (
              <CheckCircle2 size={16} className="shrink-0" />
            ) : (
              <AlertCircle size={16} className="shrink-0" />
            )}
            <span>
              {importSummary.created > 0 && importSummary.failed === 0 && importSummary.skipped === 0
                ? `Import complete — ${importSummary.created} student account${importSummary.created === 1 ? '' : 's'} created`
                : importSummary.created > 0
                ? `Import complete — ${importSummary.created} created, ${importSummary.skipped} skipped, ${importSummary.failed} failed`
                : `Import finished — no accounts created (${importSummary.skipped} skipped, ${importSummary.failed} failed)`}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black text-gray-900">Import Summary</span>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                Created: {importSummary.created}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                Skipped: {importSummary.skipped}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold">
                Failed: {importSummary.failed}
              </span>
            </div>
          </div>

          {(importSummary.failed > 0 || importSummary.skipped > 0) && importSummary.failedRows.length > 0 && (
            <div className="bg-white border border-rose-200/80 rounded-xl p-2.5 space-y-1 max-h-32 overflow-y-auto">
              <p className="text-[10.5px] font-bold text-rose-800">Skipped / Failed Row Details:</p>
              {importSummary.failedRows.map((fr, i) => (
                <div key={i} className="text-[10.5px] text-rose-700">
                  Row {fr.rowNumber} ({fr.usn || fr.email || fr.fullName || 'Unknown'}): {fr.reason}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {canExportCredentials && importSummary.createdCredentials.length > 0 && (
              <button
                type="button"
                onClick={() => downloadCreatedCredentialsExcel(importSummary.createdCredentials)}
                className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <KeyRound size={13} /> Download Login Credentials (.xlsx)
              </button>
            )}
            {(importSummary.failed > 0 || importSummary.skipped > 0) && importSummary.failedRows.length > 0 && (
              <button
                type="button"
                onClick={() => downloadFailedImportRows(importSummary.failedRows)}
                className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-700 font-bold text-[11px] hover:bg-rose-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={13} /> Download Failed / Skipped Rows (.xlsx)
              </button>
            )}
          </div>
          {canExportCredentials && importSummary.createdCredentials.length > 0 && (
            <p className="text-[10.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5">
              Temporary passwords are kept in memory for this import session only and are cleared as soon as you close this window.
            </p>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
        {!inline && onClose && (
          <button
            type="button"
            onClick={handleClose}
            className={`px-4 py-2 rounded-xl font-bold cursor-pointer ${
              importSummary
                ? 'bg-slate-900 hover:bg-slate-800 text-white'
                : 'border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            {importSummary ? 'Done & Return' : 'Close'}
          </button>
        )}
        {!importSummary && (
          <button
            type="button"
            disabled={isImporting || validRows.length === 0}
            onClick={handleExecuteImport}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isImporting ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Importing {validRows.length} Student(s)...</span>
              </>
            ) : (
              <>
                <Upload size={14} />
                <span>
                  Import {validRows.length} Valid Student{validRows.length === 1 ? '' : 's'}
                </span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );

  if (inline) {
    return (
      <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
            <FileSpreadsheet size={16} />
          </div>
          <div>
            <h3 className="text-sm font-black text-gray-900">Bulk Excel Student Import</h3>
            <p className="text-[11px] text-gray-500">
              Upload .xlsx or .xls workbook to validate, normalize, and enroll students
            </p>
          </div>
        </div>
        {content}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-white w-full max-w-4xl rounded-3xl p-6 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
              <FileSpreadsheet size={16} />
            </div>
            <div>
              <h3 className="text-sm font-black text-gray-900">Import Students from Excel</h3>
              <p className="text-[10.5px] text-gray-500">
                Upload .xlsx or .xls workbook with preview, canonical normalization, and enrollment
              </p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={handleClose}
              className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100 cursor-pointer"
            >
              <X size={18} />
            </button>
          )}
        </div>
        {content}
      </div>
    </div>
  );
};
