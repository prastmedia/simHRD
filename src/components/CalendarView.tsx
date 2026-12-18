import React, { useState } from 'react';
import { useApp } from './AppContext';
import { CustomHoliday } from '../types';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  Trash2, 
  Info, 
  Check, 
  X, 
  HelpCircle,
  AlertTriangle
} from 'lucide-react';

export default function CalendarView() {
  const { holidays, addHoliday, deleteHoliday, speakText, confirmDelete } = useApp();

  // Selected calendar view state
  const [currentYear, setCurrentYear] = useState<number>(2026);
  const [currentMonth, setCurrentMonth] = useState<number>(0); // 0 = Januari, 11 = Desember

  // Form modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState('');
  const [holidayName, setHolidayName] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  const monthsList = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const daysOfWeek = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

  // Change Month helpers
  const prevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(prev => prev > 2026 ? prev - 1 : 2026);
    } else {
      setCurrentMonth(prev => prev - 1);
    }
  };

  const nextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(prev => prev + 1);
    } else {
      setCurrentMonth(prev => prev + 1);
    }
  };

  // Generate days for grid
  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (year: number, month: number) => {
    return new Date(year, month, 1).getDay(); // 0 is Sunday, 6 is Saturday
  };

  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const firstDayIndex = getFirstDayOfMonth(currentYear, currentMonth);

  // Pad the grid array
  const calendarCells = [];
  
  // Previous month cells for padding
  const prevMonthDays = currentMonth === 0 
    ? getDaysInMonth(currentYear - 1, 11) 
    : getDaysInMonth(currentYear, currentMonth - 1);

  for (let i = firstDayIndex - 1; i >= 0; i--) {
    const padDay = prevMonthDays - i;
    const padMonth = currentMonth === 0 ? 11 : currentMonth - 1;
    const padYear = currentMonth === 0 ? currentYear - 1 : currentYear;
    const formattedMonth = String(padMonth + 1).padStart(2, '0');
    const formattedDay = String(padDay).padStart(2, '0');
    const dateStr = `${padYear}-${formattedMonth}-${formattedDay}`;
    calendarCells.push({
      day: padDay,
      isCurrentMonth: false,
      dateStr
    });
  }

  // Current month cells
  for (let i = 1; i <= daysInMonth; i++) {
    const formattedMonth = String(currentMonth + 1).padStart(2, '0');
    const formattedDay = String(i).padStart(2, '0');
    const dateStr = `${currentYear}-${formattedMonth}-${formattedDay}`;
    calendarCells.push({
      day: i,
      isCurrentMonth: true,
      dateStr
    });
  }

  // Next month cells for padding to make complete rows (multiples of 7)
  const remainingCells = 42 - calendarCells.length; // standard 6 rows
  for (let i = 1; i <= remainingCells; i++) {
    const padMonth = currentMonth === 11 ? 0 : currentMonth + 1;
    const padYear = currentMonth === 11 ? currentYear + 1 : currentYear;
    const formattedMonth = String(padMonth + 1).padStart(2, '0');
    const formattedDay = String(i).padStart(2, '0');
    const dateStr = `${padYear}-${formattedMonth}-${formattedDay}`;
    calendarCells.push({
      day: i,
      isCurrentMonth: false,
      dateStr
    });
  }

  // Format date helper (DD MMMM YYYY)
  const formatIndonesianDate = (dateStr: string) => {
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const year = parts[0];
    const monthIdx = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    return `${day} ${monthsList[monthIdx]} ${year}`;
  };

  // Click on a date cell
  const handleDateClick = (dateStr: string) => {
    // Restrictions: Minimum 2026 onwards for holidays
    const parts = dateStr.split('-');
    const year = parseInt(parts[0], 10);
    if (year < 2026) {
      speakText('Sistem kalender libur hanya mendukung tahun 2026 ke atas.');
      alert('Kalender libur hanya dapat disetel mulai dari tahun 2026 ke atas.');
      return;
    }

    const existingHoliday = holidays.find(h => h.date === dateStr);
    setSelectedDate(dateStr);
    
    if (existingHoliday) {
      setHolidayName(existingHoliday.name);
      setIsEditing(true);
    } else {
      setHolidayName('');
      setIsEditing(false);
    }
    
    setIsModalOpen(true);
  };

  // Save/Add holiday handler
  const handleSaveHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayName.trim()) {
      alert('Nama hari libur harus diisi!');
      return;
    }

    const holiday: CustomHoliday = {
      id: selectedDate,
      date: selectedDate,
      name: holidayName.trim(),
      isManual: true
    };

    addHoliday(holiday);
    setIsModalOpen(false);
    speakText(`Berhasil menyimpan hari libur ${holidayName} pada ${formatIndonesianDate(selectedDate)}`);
  };

  // Delete holiday with confirmation code 'hapus'
  const handleDeleteHolidayClick = (dateStr: string, name: string) => {
    confirmDelete({
      title: 'Hapus Hari Libur Nasional',
      itemName: `${name} (${formatIndonesianDate(dateStr)})`,
      message: `Apakah Anda yakin ingin menghapus data hari libur "${name}" pada tanggal ${formatIndonesianDate(dateStr)}? Data kalender libur ini akan dihapus dari acuan perhitungan lembur.`,
      confirmButtonText: 'Hapus Hari Libur',
      dangerDetails: [
        `Tanggal Libur: ${formatIndonesianDate(dateStr)}`,
        `Keterangan: ${name}`,
        'Penghapusan ini memengaruhi tarif kompensasi lembur hari libur pada tanggal bersangkutan.'
      ],
      onConfirm: () => {
        deleteHoliday(dateStr);
        setIsModalOpen(false);
        speakText(`Hari libur berhasil dihapus.`);
      }
    });
  };

  // Get holidays for the current active year
  const activeYearHolidays = holidays.filter(h => h.date.startsWith(String(currentYear)));

  return (
    <div className="space-y-6" id="calendar-view-container">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-brand-500" />
            Kalender Hari Libur Nasional
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manajemen hari libur nasional Indonesia untuk acuan lembur hari libur dan perhitungan penggajian.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Year select input for easy quick jump */}
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 shadow-sm">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Tahun</span>
            <input 
              type="number" 
              min={2026}
              max={2100}
              value={currentYear}
              onChange={(e) => {
                const yr = Number(e.target.value);
                if (yr >= 2026) setCurrentYear(yr);
              }}
              className="w-16 bg-transparent text-xs font-mono font-bold text-slate-800 dark:text-slate-200 focus:outline-none border-none p-0"
            />
          </div>

          <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1 shadow-sm">
            <button 
              onClick={prevMonth}
              className="p-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-400"
              title="Bulan Sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold px-3 text-slate-800 dark:text-slate-200 min-w-[120px] text-center">
              {monthsList[currentMonth]} {currentYear}
            </span>
            <button 
              onClick={nextMonth}
              className="p-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-400"
              title="Bulan Berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Info Alert */}
      <div className="bg-blue-50/50 dark:bg-blue-950/10 border border-blue-100 dark:border-blue-900/40 p-4 rounded-xl flex gap-3 items-start">
        <Info className="w-4.5 h-4.5 text-blue-500 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-700 dark:text-blue-300 space-y-1">
          <p className="font-bold">Informasi Integrasi Penggajian & Lembur Hari Libur:</p>
          <p className="leading-relaxed">
            Setiap tanggal yang ditandai sebagai hari libur di sini akan dijadikan referensi utama oleh sistem absensi dan payroll. 
            Jika karyawan melakukan absensi / lembur pada tanggal libur tersebut, sistem akan menghitung upah lemburnya menggunakan 
            <strong className="mx-1 text-slate-950 dark:text-white">Tarif Lembur Khusus Hari Libur</strong> yang dikonfigurasi di Parameter Gaji.
          </p>
          <div className="pt-1 flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-red-500 inline-block"></span>
            <span>Tanggal yang disorot merah adalah Hari Libur Nasional / Libur Khusus.</span>
          </div>
        </div>
      </div>

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        
        {/* Calendar Grid card */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-2xs p-3.5">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Grid Kalender {monthsList[currentMonth]} {currentYear}
            </h2>
            <span className="text-[10px] text-slate-400 font-medium">Klik tanggal untuk kelola hari libur</span>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
            {daysOfWeek.map((day, idx) => (
              <div 
                key={day} 
                className={`text-[10px] font-black uppercase py-1 tracking-wider ${
                  idx === 0 ? 'text-red-500' : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {day.substring(0, 3)}
              </div>
            ))}
          </div>

          {/* Calendar days grid */}
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, index) => {
              const cellHoliday = holidays.find(h => h.date === cell.dateStr);
              const isSunday = new Date(cell.dateStr).getDay() === 0;

              return (
                <button
                  key={`${cell.dateStr}-${index}`}
                  onClick={() => handleDateClick(cell.dateStr)}
                  className={`min-h-[56px] flex flex-col justify-between p-1 rounded-lg border text-left transition-all relative group cursor-pointer ${
                    !cell.isCurrentMonth 
                      ? 'bg-slate-50/50 dark:bg-slate-950/20 text-slate-300 dark:text-slate-700 border-slate-100 dark:border-slate-800/40 opacity-40' 
                      : cellHoliday 
                        ? 'bg-red-50/70 dark:bg-red-950/15 border-red-200 dark:border-red-900/50 hover:bg-red-100/70' 
                        : isSunday
                          ? 'bg-red-50/20 dark:bg-red-950/5 border-slate-100 dark:border-slate-800/80 hover:bg-slate-100/40'
                          : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex justify-between items-center w-full">
                    <span className={`text-[10px] font-mono font-bold ${
                      cellHoliday || isSunday
                        ? 'text-red-600 dark:text-red-400' 
                        : 'text-slate-600 dark:text-slate-400'
                    }`}>
                      {cell.day}
                    </span>
                    {cellHoliday && (
                      <span className="w-1.5 h-1.5 rounded-full bg-red-600 dark:bg-red-400 shrink-0"></span>
                    )}
                  </div>

                  {/* Holiday text or click hint */}
                  <div className="w-full overflow-hidden text-ellipsis line-clamp-2 mt-0.5">
                    {cellHoliday ? (
                      <span className="text-[8px] font-bold text-red-700 dark:text-red-400 block leading-tight break-words">
                        {cellHoliday.name}
                      </span>
                    ) : (
                      <span className="text-[8px] text-slate-300 dark:text-slate-700 font-bold group-hover:opacity-100 lg:opacity-0 transition-opacity uppercase tracking-wider block">
                        + libur
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sidebar details panel */}
        <div className="space-y-4">
          
          {/* List of holidays for active year */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-2xs p-3.5 flex flex-col justify-between min-h-[350px]">
            <div>
              <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Daftar Libur Tahun {currentYear}
                </h2>
                <span className="bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 font-mono text-[10px] font-bold px-2 py-0.5 rounded-full">
                  {activeYearHolidays.length} Hari Libur
                </span>
              </div>

              {activeYearHolidays.length === 0 ? (
                <div className="text-center py-12 text-slate-400 dark:text-slate-600 flex flex-col items-center gap-2">
                  <CalendarIcon className="w-8 h-8 opacity-40" />
                  <p className="text-xs font-medium">Belum ada hari libur untuk tahun {currentYear}</p>
                  <p className="text-[10px]">Klik tanggal pada kalender untuk mendaftarkan hari libur baru secara manual.</p>
                </div>
              ) : (
                <div className="max-h-[350px] overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                  {activeYearHolidays.map((h) => (
                    <div 
                      key={h.id} 
                      className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl flex justify-between items-center group transition-colors hover:border-red-200 dark:hover:border-red-900/30"
                    >
                      <div className="overflow-hidden mr-2">
                        <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 block leading-none mb-1">
                          {formatIndonesianDate(h.date)}
                        </span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
                          {h.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleDateClick(h.date)}
                          className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-brand-500 transition-colors"
                          title="Edit"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteHolidayClick(h.date, h.name)}
                          className="p-1 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg text-slate-400 hover:text-red-600 transition-colors"
                          title="Hapus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 mt-4 text-[10px] text-slate-400 dark:text-slate-500 leading-normal flex gap-1.5 items-start">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              <span>
                Sistem kalender ini mendukung tahun 2026 sampai tak terbatas. Gunakan input tahun di kanan atas untuk berpindah ke tahun yang jauh di masa depan.
              </span>
            </div>
          </div>
          
        </div>

      </div>

      {/* Edit/Add Holiday Modal Dialog */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setIsModalOpen(false)}></div>
          
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-md overflow-hidden relative z-10 transition-all transform scale-100">
            <div className="bg-slate-900 p-4 text-white flex justify-between items-center">
              <div>
                <h3 className="text-sm font-bold tracking-wide uppercase">
                  {isEditing ? 'Ubah Hari Libur' : 'Setel Hari Libur'}
                </h3>
                <p className="text-[10px] text-slate-400 font-mono mt-1">
                  {formatIndonesianDate(selectedDate)}
                </p>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <form onSubmit={handleSaveHoliday} className="p-5 space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase tracking-wider">Nama Hari Libur / Keterangan</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Idul Fitri, Hari Kemerdekaan, Cuti Bersama"
                  value={holidayName}
                  onChange={(e) => setHolidayName(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:ring-1 focus:ring-brand-500 focus:outline-none font-medium"
                  autoFocus
                />
              </div>

              <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-xl text-[10px] text-slate-500 leading-normal flex gap-2">
                <Info className="w-4 h-4 text-brand-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold mb-0.5">Implikasi Penggajian:</p>
                  <span>
                    Jika disimpan, hari ini akan diperlakukan sebagai hari libur penuh. Upah lembur pada hari ini otomatis dikalikan tarif upah lembur khusus hari libur.
                  </span>
                </div>
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                {isEditing && (
                  <button
                    type="button"
                    onClick={() => handleDeleteHolidayClick(selectedDate, holidayName)}
                    className="mr-auto px-3 py-2 border border-red-200 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
