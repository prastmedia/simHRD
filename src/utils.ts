import { 
  Employee, 
  AttendanceRecord, 
  PayrollSummary, 
  PayrollParameters, 
  CustomHoliday,
  EmployeePeriodDeduction,
  PotonganKaryawanDetail,
  PrestasiRecord
} from './types';

// Format number to IDR (Rupiah) with dot thousands separator and 2 decimal digits with comma (e.g. Rp 4.500.000,00)
export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);
}

// Format number to Indonesian standard string with dot thousands separator and 2 decimal digits with comma (e.g. 4.500.000,00)
export function formatAngka(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);
}

// Check if employee is management or director (Staff Manajemen)
export function isManagementOrDirector(jabatan: string, emp?: Employee): boolean {
  if (emp && typeof emp.isStaffManajemen === 'boolean') {
    return emp.isStaffManajemen;
  }
  if (emp?.departemen && emp.departemen.toLowerCase().includes('direksi')) {
    return true;
  }
  if (emp?.grup && (emp.grup.toLowerCase().includes('management') || emp.grup.toLowerCase().includes('executive'))) {
    return true;
  }
  if (emp?.statusPekerjaan && emp.statusPekerjaan.toLowerCase().includes('manajemen')) {
    return true;
  }
  const j = (jabatan || '').toLowerCase();
  return (
    j.includes('direktur') || 
    j.includes('manager') || 
    j.includes('manajer') || 
    j.includes('direksi') || 
    j.includes('kepala') || 
    j.includes('pimpinan') || 
    j.includes('supervisor') ||
    j.includes('manajemen') ||
    j.includes('vp') ||
    j.includes('ceo') ||
    j.includes('cfo') ||
    j.includes('coo')
  );
}

// Helper to check if an Employee object or Jabatan string belongs to Staff Manajemen
export function isManagementEmployee(empOrJabatan: Employee | string, maybeEmp?: Employee): boolean {
  if (!empOrJabatan) return false;
  if (typeof empOrJabatan === 'string') {
    return isManagementOrDirector(empOrJabatan, maybeEmp);
  }
  return isManagementOrDirector(empOrJabatan.jabatan, empOrJabatan);
}

// Calculate payroll summaries for a list of employees based on attendance records within a date range
export function calculatePayrollForPeriod(
  employees: Employee[],
  attendance: AttendanceRecord[],
  startDate: string,
  endDate: string,
  params?: PayrollParameters,
  holidays?: CustomHoliday[],
  periodDeductions?: EmployeePeriodDeduction[],
  periodKey?: string,
  prestasiRecords?: PrestasiRecord[]
): PayrollSummary[] {
  const start = new Date(startDate);
  const end = new Date(endDate);

  const activeParams = params || {
    potonganAlpha: 150000,
    potonganIjin: 75000,
    potonganSakit: 25000,
    tarifLembur: 35000,
    potonganBpjsKetenagakerjaan: 150000,
    potonganBpjsPensiun: 50000,
    potonganBpjsKesehatan: 75000,
    tunjanganSkill: 300000,
    bonus: 500000,
    potonganKoperasi: 25000,
    potonganToko: 40000,
    potonganTerlambat: 10000,
    bonusKhusus: 200000
  };
  
  return employees.map(emp => {
    // Filter attendance records for this employee in the date range
    const empRecords = attendance.filter(rec => {
      const recDate = new Date(rec.tanggal);
      return rec.nik === emp.nik && recDate >= start && recDate <= end;
    });
    
    // Aggregate values
    let jumlahJamKehadiran = 0;
    let jumlahJamLembur = 0;
    let ijin = 0;
    let sakit = 0;
    let alpha = 0;
    let cuti = 0;
    let hadir = 0;
    let terlambatCount = 0;
    
    let lelayuCount = 0;
    let kepentinganKeluargaCount = 0;
    let sakitDokterCount = 0;
    let ijinLainCount = 0;
    
    empRecords.forEach(rec => {
      if (rec.status === 'Hadir' || rec.status === 'Terlambat') {
        hadir++;
        jumlahJamKehadiran += rec.jamKerja || 0;
        jumlahJamLembur += rec.jamLembur || 0;
        
        // Late calculation (check if check-in is after 08:00)
        if (rec.jamMasuk) {
          const [h, m] = rec.jamMasuk.split(':').map(Number);
          if (h > 8 || (h === 8 && m > 0)) {
            terlambatCount++;
          }
        }
      } else if (rec.status === 'Ijin Lelayu') {
        ijin++;
        lelayuCount++;
      } else if (rec.status === 'Ijin Kepentingan Keluarga') {
        ijin++;
        kepentinganKeluargaCount++;
      } else if (rec.status === 'Ijin Sakit (Surat Dokter)' || rec.status === 'Sakit') {
        sakit++;
        sakitDokterCount++;
      } else if (rec.status === 'Ijin') {
        ijin++;
        const text = ((rec.kategoriIjin || '') + ' ' + (rec.keterangan || '')).toLowerCase();
        if (text.includes('lelayu') || text.includes('duka') || text.includes('kematian')) {
          lelayuCount++;
        } else if (text.includes('keluarga') || text.includes('kepentingan')) {
          kepentinganKeluargaCount++;
        } else if (text.includes('sakit') || text.includes('dokter')) {
          sakitDokterCount++;
        } else {
          ijinLainCount++;
        }
      } else if (rec.status === 'Alpha') {
        alpha++;
      } else if (rec.status === 'Cuti') {
        cuti++;
      }
    });
    
    // Standard Overtime 1st Hour calculation
    let jumlahJamLembur1 = 0;
    empRecords.forEach(rec => {
      if ((rec.status === 'Hadir' || rec.status === 'Terlambat') && rec.jamLembur > 0) {
        jumlahJamLembur1 += Math.min(1, rec.jamLembur);
      }
    });
    
    // Base Insentif Parameters & Rules (Per-employee overrides default system parameter)
    const baseInsentifKehadiran = emp.tunjanganKehadiran !== undefined && emp.tunjanganKehadiran > 0 
      ? emp.tunjanganKehadiran 
      : 65000;
    const baseInsentifTambahan = emp.tunjanganEkstra !== undefined && emp.tunjanganEkstra > 0 
      ? emp.tunjanganEkstra 
      : 35000;
    const alphaMultiplier = 2; // "jika alpha di potong gaji 2 kali gaji pokok per hari"

    let insentifKehadiranVal = baseInsentifKehadiran;
    let insentifTambahanVal = baseInsentifTambahan;
    let insentifKehadiranStatus: 'Diterima' | 'Gugur' = 'Diterima';
    let insentifTambahanStatus: 'Diterima' | 'Gugur' = 'Diterima';
    const insentifNotes: string[] = [];

    // Gaji Pokok Harian (per 25 hari kerja)
    const gajiPokokHarian = Math.round(emp.gajiPokok / 25);

    // Deductions rules:
    // - Mangkir/Alpha: Potong Gaji 2x Gaji Pokok Harian per hari
    let potongAlpha = 0;
    if (alpha > 0) {
      insentifKehadiranVal = 0;
      insentifTambahanVal = 0;
      insentifKehadiranStatus = 'Gugur';
      insentifTambahanStatus = 'Gugur';
      potongAlpha = alpha * alphaMultiplier * gajiPokokHarian;
      insentifNotes.push(`Alpha ${alpha}x (Gugur Semua Insentif & Potong Gaji 2x Gaji Pokok Harian per hari)`);
    }

    if (alpha === 0) {
      const totalLelayuKeluarga = lelayuCount + kepentinganKeluargaCount;

      // 1. Check for complete forfeiture (gugur semua):
      // - Accumulation of Ijin Lelayu and Ijin Kepentingan Keluarga is 2 times or more
      // - Or Ijin Sakit (dokter) is more than 3 times
      // - Or there's any general/other Ijin (ijinLainCount > 0)
      if (totalLelayuKeluarga >= 2 || sakitDokterCount > 3 || ijinLainCount > 0) {
        insentifKehadiranVal = 0;
        insentifTambahanVal = 0;
        insentifKehadiranStatus = 'Gugur';
        insentifTambahanStatus = 'Gugur';

        if (totalLelayuKeluarga >= 2) {
          insentifNotes.push(`Ijin Lelayu & Keluarga akumulasi ${totalLelayuKeluarga}x (Gugur Semua Insentif)`);
        }
        if (sakitDokterCount > 3) {
          insentifNotes.push(`Ijin Sakit Dokter >3x (${sakitDokterCount}x) (Gugur Semua Insentif)`);
        }
        if (ijinLainCount > 0) {
          insentifNotes.push(`Ijin Lain (${ijinLainCount}x) (Gugur Semua Insentif)`);
        }
      } 
      // 2. Check for partial forfeiture (gugur tunjangan kehadiran, dapat insentif tambahan):
      // - Accumulation of Ijin Lelayu & Keluarga is exactly 1 time
      // - Or Ijin Sakit (dokter) is between 1 and 3 times
      else if (totalLelayuKeluarga === 1 || (sakitDokterCount > 0 && sakitDokterCount <= 3)) {
        insentifKehadiranVal = 0;
        insentifKehadiranStatus = 'Gugur';
        
        if (totalLelayuKeluarga === 1) {
          insentifNotes.push(`Ijin Lelayu/Keluarga 1x (Gugur Tunjangan Kehadiran Rp 65.000, Dapat Insentif Tambahan Rp 35.000)`);
        }
        if (sakitDokterCount > 0 && sakitDokterCount <= 3) {
          insentifNotes.push(`Ijin Sakit Dokter <=3x (${sakitDokterCount}x) (Gugur Tunjangan Kehadiran Rp 65.000, Dapat Insentif Tambahan Rp 35.000)`);
        }
      } 
      // 3. Perfect attendance (no permits/absence/cuti)
      else {
        insentifNotes.push('Masuk Full (Mendapat Tunjangan Kehadiran Rp 65.000 & Insentif Tambahan Rp 35.000)');
      }
    }

    const insentifKeterangan = insentifNotes.join('; ');

    const potongIjin = ijin * activeParams.potonganIjin;
    const potongSakit = sakit * activeParams.potonganSakit;

    const isBpjsDynamic = !!activeParams.bpjsKetenagakerjaan_isDynamic;
    let pBpjsKetap = 0;
    if (isBpjsDynamic) {
      let bpjsKetapRate = 0;
      if (activeParams.bpjsKetenagakerjaan_jht_enabled) bpjsKetapRate += (activeParams.bpjsKetenagakerjaan_jht_rate || 0);
      if (activeParams.bpjsKetenagakerjaan_jkk_enabled) bpjsKetapRate += (activeParams.bpjsKetenagakerjaan_jkk_rate || 0);
      if (activeParams.bpjsKetenagakerjaan_jkm_enabled) bpjsKetapRate += (activeParams.bpjsKetenagakerjaan_jkm_rate || 0);
      if (activeParams.bpjsKetenagakerjaan_jp_enabled) bpjsKetapRate += (activeParams.bpjsKetenagakerjaan_jp_rate || 0);
      if (activeParams.bpjsKetenagakerjaan_jkp_enabled) bpjsKetapRate += (activeParams.bpjsKetenagakerjaan_jkp_rate || 0);

      if (emp.potonganBpjsKetenagakerjaan !== undefined && emp.potonganBpjsKetenagakerjaan > 0) {
        pBpjsKetap = emp.potonganBpjsKetenagakerjaan;
      } else {
        pBpjsKetap = Math.round(emp.gajiPokok * (bpjsKetapRate / 100));
      }
    } else {
      pBpjsKetap = emp.potonganBpjsKetenagakerjaan !== undefined ? emp.potonganBpjsKetenagakerjaan : activeParams.potonganBpjsKetenagakerjaan;
    }

    const pBpjsPens = 0; // BPJS Pensiun has been merged into BPJS Ketenagakerjaan (JP)
    
    const isBpjsKesDynamic = !!activeParams.bpjsKesehatan_isDynamic;
    let pBpjsKes = 0;
    if (isBpjsKesDynamic) {
      if (emp.potonganBpjsKesehatan !== undefined && emp.potonganBpjsKesehatan > 0) {
        pBpjsKes = emp.potonganBpjsKesehatan;
      } else {
        const bpjsKesRate = activeParams.bpjsKesehatan_rate !== undefined ? activeParams.bpjsKesehatan_rate : 1.0;
        pBpjsKes = Math.round(emp.gajiPokok * (bpjsKesRate / 100));
      }
    } else {
      pBpjsKes = emp.potonganBpjsKesehatan !== undefined ? emp.potonganBpjsKesehatan : activeParams.potonganBpjsKesehatan;
    }

    // Retrieve active dynamic fields, defaulting to standard fields if not specified
    const dynamicFields = activeParams.dynamicFields || [
      { id: 'tunjanganSkill', name: 'Tunjangan Skill', type: 'tambahan', defaultValue: activeParams.tunjanganSkill ?? 250000 },
      { id: 'bonus', name: 'Bonus', type: 'tambahan', defaultValue: activeParams.bonus ?? 300000 },
      { id: 'bonusKhusus', name: 'Bonus Khusus', type: 'tambahan', defaultValue: activeParams.bonusKhusus ?? 100000 },
      { id: 'potonganKoperasi', name: 'Potongan Koperasi', type: 'potongan', defaultValue: activeParams.potonganKoperasi ?? 15000 },
      { id: 'potonganToko', name: 'Potongan Toko', type: 'potongan', defaultValue: activeParams.potonganToko ?? 20000 },
      { id: 'potonganTerlambat', name: 'Potongan Terlambat', type: 'potongan', defaultValue: activeParams.potonganTerlambat ?? 5000 },
    ];

    let totalTambahanDynamic = 0;
    let totalPotonganDynamic = 0;
    const resolvedDynamicValues: Record<string, number> = {};

    dynamicFields.forEach(f => {
      let val = f.defaultValue;
      if (emp.customValues && emp.customValues[f.id] !== undefined) {
        val = emp.customValues[f.id];
      } else if ((emp as any)[f.id] !== undefined) {
        val = (emp as any)[f.id];
      }
      
      resolvedDynamicValues[f.id] = val;

      if (f.type === 'tambahan') {
        totalTambahanDynamic += val;
      } else {
        if (f.id === 'potonganTerlambat') {
          totalPotonganDynamic += terlambatCount * val;
        } else {
          totalPotonganDynamic += val;
        }
      }
    });

    // Process manual custom components defined per employee
    if (emp.customManualComponents && Array.isArray(emp.customManualComponents)) {
      emp.customManualComponents.forEach(comp => {
        resolvedDynamicValues[comp.id || comp.name] = comp.amount || 0;
        if (comp.type === 'tambahan') {
          totalTambahanDynamic += comp.amount || 0;
        } else {
          totalPotonganDynamic += comp.amount || 0;
        }
      });
    }

    // Resolve non-permanent deductions (Koperasi, Tabungan, Kasbon, etc.)
    // If not set for the current period, automatically inherit from the most recent prior period!
    let nonPermanentRecord: EmployeePeriodDeduction | undefined;
    let isInherited = false;
    const targetPeriodKey = periodKey || endDate.substring(0, 7);

    if (periodDeductions && periodDeductions.length > 0) {
      // 1. Direct match for current period
      nonPermanentRecord = periodDeductions.find(d => d.periodeKey === targetPeriodKey && d.nik === emp.nik);
      
      // 2. If no record for current period, follow previous configuration ("jika tidak ada perubahan maka masih mengikuti nilai potongan yang sudah diatur sebelumnya")
      if (!nonPermanentRecord) {
        const priorRecords = periodDeductions
          .filter(d => d.nik === emp.nik && d.periodeKey < targetPeriodKey)
          .sort((a, b) => b.periodeKey.localeCompare(a.periodeKey));
        if (priorRecords.length > 0) {
          nonPermanentRecord = priorRecords[0];
          isInherited = true;
        }
      }
    }

    let nonPermanentDeductionsTotal = 0;
    let potonganBelanjaKop = 0;
    let potonganIuranKop = 0;
    let potonganTokoNonPerm = 0;
    let hasTokoInNonPerm = false;
    const nonPermanentDeductionItems: PotonganKaryawanDetail[] = [];

    if (nonPermanentRecord && nonPermanentRecord.items && nonPermanentRecord.items.length > 0) {
      nonPermanentRecord.items.forEach(it => {
        nonPermanentDeductionItems.push(it);
        const nom = Number(it.nominal) || 0;
        nonPermanentDeductionsTotal += nom;
        const lowerName = (it.jenisPotonganNama || '').toLowerCase();
        if (it.jenisPotonganId === 'kasbon_toko' || lowerName.includes('toko') || lowerName.includes('kasbon')) {
          potonganTokoNonPerm += nom;
          hasTokoInNonPerm = true;
        } else if (it.jenisPotonganId === 'iuran_koperasi' || lowerName.includes('iuran') || lowerName.includes('tabungan')) {
          potonganIuranKop += nom;
        } else {
          potonganBelanjaKop += nom;
        }
      });
      
      // Subtract default static potonganKoperasi (and potonganToko if present in non-permanent record) to avoid double counting
      const defaultStaticKop = resolvedDynamicValues['potonganKoperasi'] || 0;
      const defaultStaticToko = hasTokoInNonPerm ? (resolvedDynamicValues['potonganToko'] || 0) : 0;
      totalPotonganDynamic = totalPotonganDynamic - defaultStaticKop - defaultStaticToko + nonPermanentDeductionsTotal;
      resolvedDynamicValues['potonganKoperasi'] = nonPermanentDeductionsTotal - potonganTokoNonPerm;
      if (hasTokoInNonPerm) {
        resolvedDynamicValues['potonganToko'] = potonganTokoNonPerm;
      }
    }

    const totalPotongan = potongAlpha + potongIjin + potongSakit + pBpjsKetap + pBpjsPens + pBpjsKes + totalPotonganDynamic;
    
    // Overtime Bonus: Integrated with Indonesian Holidays (using special rate for holidays/Sundays)
    let jumlahJamLemburLibur = 0;
    let lemburBonus = 0;
    empRecords.forEach(rec => {
      if ((rec.status === 'Hadir' || rec.status === 'Terlambat') && rec.jamLembur > 0) {
        const isHoliday = new Date(rec.tanggal).getDay() === 0 || (holidays && holidays.some(h => h.date === rec.tanggal));
        if (isHoliday) {
          jumlahJamLemburLibur += rec.jamLembur;
          lemburBonus += rec.jamLembur * (activeParams.tarifLemburHariLibur ?? 50000);
        } else {
          lemburBonus += rec.jamLembur * activeParams.tarifLembur;
        }
      }
    });

    // Prestasi & Penghargaan: Nominal Hadiah / Bonus (Rp) dikalikan jumlah hari kerja sesuai rekap absensi
    let tambahanBonusPrestasi = 0;
    const matchingPrestasi: PrestasiRecord[] = [];
    if (prestasiRecords && prestasiRecords.length > 0) {
      prestasiRecords.forEach(pr => {
        if (pr.nik === emp.nik) {
          const awardDate = new Date(pr.tanggalPenghargaan);
          const inRange = (!isNaN(awardDate.getTime()) && awardDate >= start && awardDate <= end) ||
            (targetPeriodKey && pr.tanggalPenghargaan && pr.tanggalPenghargaan.startsWith(targetPeriodKey));
          
          if (inRange) {
            matchingPrestasi.push(pr);
            // Jumlah hari kerja: use pr.jumlahHariKerja if explicitly recorded, otherwise use actual present days (hadir)
            const days = (pr.jumlahHariKerja !== undefined && pr.jumlahHariKerja > 0) ? pr.jumlahHariKerja : hadir;
            let bonusAmount = 0;
            if (pr.totalBonusPrestasi !== undefined && pr.totalBonusPrestasi > 0) {
              bonusAmount = pr.totalBonusPrestasi;
            } else if (pr.nominalPerHari !== undefined && pr.nominalPerHari > 0) {
              bonusAmount = pr.nominalPerHari * (days > 0 ? days : 1);
            } else if (pr.nominalBonus !== undefined && pr.nominalBonus > 0) {
              bonusAmount = (pr.nominalPerHari || pr.nominalBonus) * (days > 0 ? days : 1);
            }
            tambahanBonusPrestasi += bonusAmount;
          }
        }
      });
    }
    
    // Total Gaji Bersih calculation
    const totalGajiBersih = 
      emp.gajiPokok + 
      insentifKehadiranVal + 
      insentifTambahanVal + 
      emp.tunjanganPrestasi + 
      tambahanBonusPrestasi +
      emp.tunjanganJabatan + 
      emp.tunjanganLain + 
      (emp.tunjanganSkill || 0) +
      totalTambahanDynamic +
      lemburBonus - 
      totalPotongan;
      
    return {
      nik: emp.nik,
      nama: emp.nama,
      jabatan: emp.jabatan,
      departemen: emp.departemen,
      grup: emp.grup,
      masaKerja: emp.masaKerja,
      jumlahJamKehadiran: Number(jumlahJamKehadiran.toFixed(1)),
      jumlahJamLembur1: Number(jumlahJamLembur1.toFixed(1)),
      jumlahJamLembur: Number(jumlahJamLembur.toFixed(1)),
      jumlahJamLemburLibur: Number(jumlahJamLemburLibur.toFixed(1)),
      ijin,
      sakit,
      alpha,
      cuti,
      hadir,
      gajiPokok: emp.gajiPokok,
      tunjanganKehadiran: insentifKehadiranVal,
      insentifKehadiran: insentifKehadiranVal,
      insentifTambahan: insentifTambahanVal,
      insentifKehadiranStatus,
      insentifTambahanStatus,
      insentifKeterangan,
      tunjanganPrestasi: emp.tunjanganPrestasi,
      tambahanBonusPrestasi,
      prestasiRecordsDetail: matchingPrestasi,
      tunjanganJabatan: emp.tunjanganJabatan,
      tunjanganLain: emp.tunjanganLain,
      
      // New fields in summary
      tunjanganSkill: resolvedDynamicValues['tunjanganSkill'] ?? 0,
      bonus: resolvedDynamicValues['bonus'] ?? 0,
      bonusKhusus: resolvedDynamicValues['bonusKhusus'] ?? 0,
      potonganBpjsKetenagakerjaan: pBpjsKetap,
      potonganBpjsPensiun: pBpjsPens,
      potonganBpjsKesehatan: pBpjsKes,
      potonganKoperasi: resolvedDynamicValues['potonganKoperasi'] ?? 0,
      potonganToko: resolvedDynamicValues['potonganToko'] ?? 0,
      potonganTerlambat: resolvedDynamicValues['potonganTerlambat'] !== undefined ? (terlambatCount * resolvedDynamicValues['potonganTerlambat']) : 0,
      terlambatCount,

      totalPotongan,
      totalGajiBersih: Math.max(0, totalGajiBersih),
      dynamicValues: resolvedDynamicValues,

      // Non-permanent & Cooperative Deductions breakdown
      potonganBelanjaKoperasi: potonganBelanjaKop,
      potonganIuranKoperasi: potonganIuranKop,
      nonPermanentDeductionsTotal,
      nonPermanentDeductionItems,
      isDeductionInherited: isInherited,
    };
  });
}

// Generate CSV data for export
export function convertPayrollToCSV(summaries: PayrollSummary[]): string {
  const headers = [
    'NO', 'NO. INDUK', 'NAMA', 'JABATAN', 'MASA KERJA', 
    'JAM KEHADIRAN', 'JAM LEMBUR', 'IJIN', 'SAKIT', 'ALPHA', 'CUTI', 'TERLAMBAT (KALI)',
    'GAJI POKOK', 'TUNJANGAN KEHADIRAN', 'TUNJANGAN PRESTASI', 
    'TUNJANGAN JABATAN', 'TUNJANGAN LAIN', 'TUNJANGAN SKILL', 'BONUS', 'BONUS KHUSUS',
    'POTONGAN BPJS KETENAGAKERJAAN', 'POTONGAN BPJS PENSIUN', 'POTONGAN BPJS KESEHATAN',
    'POTONGAN KOPERASI', 'POTONGAN TOKO', 'POTONGAN TERLAMBAT', 'TOTAL POTONGAN', 'TOTAL GAJI BERSIH'
  ];
  
  const rows = summaries.map((sum, index) => [
    index + 1,
    sum.nik,
    sum.nama,
    sum.jabatan,
    sum.masaKerja,
    sum.jumlahJamKehadiran,
    sum.jumlahJamLembur,
    sum.ijin,
    sum.sakit,
    sum.alpha,
    sum.cuti,
    sum.terlambatCount,
    sum.gajiPokok,
    sum.tunjanganKehadiran,
    sum.tunjanganPrestasi,
    sum.tunjanganJabatan,
    sum.tunjanganLain,
    sum.tunjanganSkill,
    sum.bonus,
    sum.bonusKhusus,
    sum.potonganBpjsKetenagakerjaan,
    sum.potonganBpjsPensiun,
    sum.potonganBpjsKesehatan,
    sum.potonganKoperasi,
    sum.potonganToko,
    sum.potonganTerlambat,
    sum.totalPotongan,
    sum.totalGajiBersih
  ]);
  
  return [
    headers.join(','),
    ...rows.map(row => row.map(val => `"${val}"`).join(','))
  ].join('\n');
}

// Helper to convert date to Indonesian Day Name
export function getIndonesianDayName(dateStr: string): string {
  const date = new Date(dateStr);
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  return days[date.getDay()];
}

// Format Date to Indonesia Standard: "25 Juni 2026"
export function formatIndonesianDate(dateStr: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

// Calculate Masa Kerja automatically from Tanggal Masuk
export function calculateMasaKerja(tanggalMasuk: string, endDateStr?: string): string {
  if (!tanggalMasuk) return '0 Bulan';
  const start = new Date(tanggalMasuk);
  const targetEnd = endDateStr ? new Date(endDateStr) : new Date();
  if (isNaN(start.getTime()) || isNaN(targetEnd.getTime()) || start > targetEnd) return '0 Bulan';

  let years = targetEnd.getFullYear() - start.getFullYear();
  let months = targetEnd.getMonth() - start.getMonth();
  let days = targetEnd.getDate() - start.getDate();

  if (days < 0) {
    months -= 1;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const parts = [];
  if (years > 0) parts.push(`${years} Tahun`);
  if (months > 0) parts.push(`${months} Bulan`);
  if (parts.length === 0) {
    const totalDays = Math.floor((targetEnd.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    return `${Math.max(0, totalDays)} Hari`;
  }
  return parts.join(' ');
}

// Calculate Usia automatically from Tanggal Lahir
export function calculateAge(tanggalLahir: string): number {
  if (!tanggalLahir) return 0;
  const dob = new Date(tanggalLahir);
  const today = new Date();
  if (isNaN(dob.getTime())) return 0;
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

export interface ContractCountdownResult {
  daysRemaining: number;
  monthsRemaining: number;
  statusText: string;
  isExpired: boolean;
  isExpiringSoon: boolean; // <= 30 days
  formattedDetail: string;
}

// Calculate remaining contract duration / hitung mundur sisa kontrak
export function calculateContractCountdown(tanggalAkhirKontrak?: string, statusPekerjaan?: string): ContractCountdownResult | null {
  if (statusPekerjaan === 'Karyawan Tetap') {
    return {
      daysRemaining: Infinity,
      monthsRemaining: Infinity,
      statusText: 'Karyawan Tetap',
      isExpired: false,
      isExpiringSoon: false,
      formattedDetail: 'Permanen (Tidak Ada Kontrak)'
    };
  }

  if (!tanggalAkhirKontrak) {
    return null;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const end = new Date(tanggalAkhirKontrak);
  end.setHours(0, 0, 0, 0);

  if (isNaN(end.getTime())) {
    return null;
  }

  const diffTime = end.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const expiredDays = Math.abs(diffDays);
    return {
      daysRemaining: diffDays,
      monthsRemaining: 0,
      statusText: `Expired (${expiredDays} hr lalu)`,
      isExpired: true,
      isExpiringSoon: false,
      formattedDetail: `Kontrak Expired (Lewat ${expiredDays} Hari)`
    };
  }

  const months = Math.floor(diffDays / 30);
  const remainingDaysInMonth = diffDays % 30;

  let detailStr = '';
  if (months > 0) {
    detailStr = `${months} Bln ${remainingDaysInMonth} Hr (${diffDays} Hari)`;
  } else {
    detailStr = `${diffDays} Hari`;
  }

  return {
    daysRemaining: diffDays,
    monthsRemaining: months,
    statusText: `Sisa ${diffDays} Hari`,
    isExpired: false,
    isExpiringSoon: diffDays <= 30,
    formattedDetail: detailStr
  };
}

/**
 * Calculate standard payroll date range (start date & end date) given year and 1-based month (e.g. year 2026, month 8 = August),
 * based on cutoff configuration (default: start on 26th of previous month, end/tutup buku on 25th of target month).
 */
export function getCutoffDateRange(
  year: number,
  month: number, // 1 - 12
  startDay: number = 26,
  endDay: number = 25
): { startDate: string; endDate: string; label: string } {
  if (startDay === 1 && (endDay >= 28 || endDay === 0)) {
    const sDate = new Date(year, month - 1, 1);
    const eDate = new Date(year, month, 0); // Last day of target month
    const sStr = sDate.toISOString().split('T')[0];
    const eStr = eDate.toISOString().split('T')[0];
    const monthName = sDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' });
    return {
      startDate: sStr,
      endDate: eStr,
      label: `1 - ${eDate.getDate()} (${monthName})`
    };
  }

  let prevYear = year;
  let prevMonth = month - 1;
  if (prevMonth < 1) {
    prevMonth = 12;
    prevYear = year - 1;
  }

  // Format YYYY-MM-DD cleanly using local numbers
  const formatYMD = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const sDate = new Date(prevYear, prevMonth - 1, startDay);
  const eDate = new Date(year, month - 1, endDay);

  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  return {
    startDate: formatYMD(sDate),
    endDate: formatYMD(eDate),
    label: `${startDay} ${monthNames[prevMonth - 1]} ${prevYear} s/d ${endDay} ${monthNames[month - 1]} ${year}`
  };
}
