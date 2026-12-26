// =====================================
// KONEKSI DATABASE MAT - SUPABASE
// =====================================

const SUPABASE_URL = "https://bvlfkxdysdbeitkeknwz.supabase.co";

const SUPABASE_ANON_KEY = "sb_publishable_4tJdY7JXs8oyJrCn0oM5sQ_H3uzQYXa";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
);

// TAMBAHKAN DI BAWAHNYA
console.log("Koneksi Supabase MAT berhasil dibuat!");
console.log("Supabase Client:", supabaseClient);

// =====================================
// EDUTRACK - PENYIMPANAN DATA
// =====================================

let jadwal = [];
let tugas = [];
let catatan = [];
let editTugasIndex = null;

// =====================================
// IDENTITAS PENGGUNA MAT
// =====================================

let rolePenggunaMAT = null;
// =====================================
// TUGAS PERKULIAHAN - MUAT MATA KULIAH
// =====================================

let daftarMataKuliahTugas = [];

async function muatMataKuliahTugas() {
    const { data: { user }, error: userError } =
        await supabaseClient.auth.getUser();

    if (userError || !user) {
        throw new Error("Sesi pengguna tidak ditemukan.");
    }

    let dataMataKuliah = [];

    // DOSEN: mengambil mata kuliah yang diampu
    if (rolePenggunaMAT === "dosen") {
        const { data, error } = await supabaseClient
            .from("courses")
            .select("id, course_name, course_code")
            .eq("lecturer_id", user.id)
            .order("course_name");

        if (error) throw error;

        dataMataKuliah = data || [];
        console.log("ID pengguna dosen:", user.id);
console.log("Data mata kuliah dosen:", dataMataKuliah);
    }

    // ADMIN: mengambil seluruh mata kuliah
    else if (rolePenggunaMAT === "admin") {
        const { data, error } = await supabaseClient
            .from("courses")
            .select("id, course_name, course_code")
            .order("course_name");

        if (error) throw error;

        dataMataKuliah = data || [];
    }

    // MAHASISWA: mengambil mata kuliah yang diikuti
    else if (rolePenggunaMAT === "mahasiswa") {
        const { data: keanggotaan, error: errorAnggota } =
            await supabaseClient
                .from("course_members")
                .select("course_id")
                .eq("student_id", user.id);

        if (errorAnggota) throw errorAnggota;

        const idMataKuliah = (keanggotaan || [])
            .map(item => item.course_id);

        if (idMataKuliah.length > 0) {
            const { data, error } = await supabaseClient
                .from("courses")
                .select("id, course_name, course_code")
                .in("id", idMataKuliah)
                .order("course_name");

            if (error) throw error;

            dataMataKuliah = data || [];
        }
    }

    daftarMataKuliahTugas = dataMataKuliah;

    // Mengisi pilihan mata kuliah untuk dosen
    const pilihan = document.getElementById(
        "pilihMataKuliahTugas"
    );

    if (pilihan) {
        pilihan.innerHTML =
            '<option value="">Pilih mata kuliah</option>';

        dataMataKuliah.forEach(mk => {
            const option = document.createElement("option");

            option.value = mk.id;
            option.textContent =
                `${mk.course_name} (${mk.course_code})`;

            pilihan.appendChild(option);
        });
    }
}

// =====================================
// HALAMAN TUGAS PERKULIAHAN
// =====================================
async function muatHalamanTugasPerkuliahan() {
    try {
        await muatMataKuliahTugas();

        // Mengambil daftar tugas dari database
        const { data: daftarTugas, error } = await supabaseClient
            .from("assignments")
            .select("id, course_id, title, description, deadline, created_at")
            .order("created_at", { ascending: false });

        if (error) throw error;

        const areaDosen = document.getElementById("daftarTugasDosen");
        const areaMahasiswa = document.getElementById("daftarTugasMahasiswa");

        // Membuat tampilan daftar tugas
function tampilkanDaftar(wadah, data) {
    if (!wadah) return;

    wadah.innerHTML = "";

    if (!data.length) {
        wadah.textContent = "Belum ada tugas perkuliahan.";
        return;
    }

    data.forEach(item => {
        const mataKuliah = daftarMataKuliahTugas.find(
            mk => mk.id === item.course_id
        );

        const kartu = document.createElement("div");
        kartu.className = "task-card";

        const judul = document.createElement("h3");
        judul.textContent = item.title;

        const namaMK = document.createElement("p");
        namaMK.textContent =
            "Mata Kuliah: " + (mataKuliah?.course_name || "-");

        const deskripsi = document.createElement("p");
        deskripsi.textContent =
            "Deskripsi: " + (item.description || "-");

        const deadline = document.createElement("p");
        deadline.textContent =
            "Batas Pengumpulan: " +
            (item.deadline
                ? new Date(item.deadline).toLocaleString("id-ID")
                : "-");

        kartu.append(judul, namaMK, deskripsi, deadline);

        if (rolePenggunaMAT === "mahasiswa") {
            const tombol = document.createElement("button");
            tombol.type = "button";
            tombol.textContent = "Kumpulkan Tugas";

            tombol.onclick = function () {
                bukaFormPengumpulan(item.id, item.title);
            };

            kartu.appendChild(tombol);
        }

        wadah.appendChild(kartu);
    });
}

        tampilkanDaftar(areaDosen, daftarTugas || []);
        tampilkanDaftar(areaMahasiswa, daftarTugas || []);

        console.log("Daftar tugas perkuliahan:", daftarTugas);
        await muatPengumpulanDosen();
        if (rolePenggunaMAT === "mahasiswa") {
    await muatHasilTugasMahasiswa();
}

    } catch (error) {
        console.error("Gagal memuat Tugas Perkuliahan:", error);
        alert("Gagal memuat tugas perkuliahan: " + error.message);
    }
}

// =====================================
// HASIL PENGUMPULAN DAN PENILAIAN MAHASISWA
// =====================================
async function muatHasilTugasMahasiswa() {
    const wadah = document.getElementById("daftarHasilTugas");
    if (!wadah) return;

    try {
        const { data: { user }, error: userError } =
            await supabaseClient.auth.getUser();

        if (userError || !user) {
            throw new Error("Sesi mahasiswa tidak ditemukan.");
        }

        const { data: submissions, error } = await supabaseClient
            .from("submissions")
            .select(`
                id,
                assignment_id,
                answer,
                file_url,
                score,
                feedback,
                submitted_at
            `)
            .eq("student_id", user.id)
            .order("submitted_at", { ascending: false });

        if (error) throw error;

        wadah.innerHTML = "";

        if (!submissions || submissions.length === 0) {
            wadah.textContent = "Belum ada tugas yang dikumpulkan.";
            return;
        }

        const { data: assignments, error: assignmentError } =
            await supabaseClient
                .from("assignments")
                .select("id, title");

        if (assignmentError) throw assignmentError;

        submissions.forEach(item => {
            const tugas = assignments.find(
                a => a.id === item.assignment_id
            );

            const kartu = document.createElement("div");
            kartu.className = "task-card";

            const judul = document.createElement("h3");
            judul.textContent = tugas?.title || "Tugas Perkuliahan";

            const tanggal = document.createElement("p");
            tanggal.textContent =
                "Tanggal Pengumpulan: " +
                (item.submitted_at
                    ? new Date(item.submitted_at).toLocaleString("id-ID")
                    : "-");

            const status = document.createElement("p");
            status.textContent =
                item.score !== null
                    ? "Status: Sudah Dinilai"
                    : "Status: Menunggu Penilaian";

            const nilai = document.createElement("p");
            nilai.textContent =
                item.score !== null
                    ? "Nilai: " + item.score
                    : "Nilai: Belum tersedia";

            const feedback = document.createElement("p");
            feedback.textContent =
                "Umpan Balik Dosen: " +
                (item.feedback || "Belum ada umpan balik.");

            kartu.append(
                judul,
                tanggal,
                status,
                nilai,
                feedback
            );

            wadah.appendChild(kartu);
        });

    } catch (error) {
        console.error("Gagal memuat hasil penilaian:", error);
        wadah.textContent =
            "Gagal memuat hasil penilaian: " + error.message;
    }
}


async function muatPengumpulanDosen() {
    const wadah = document.getElementById("daftarPengumpulanDosen");
    if (!wadah) return;

    try {
        wadah.innerHTML = "Memuat pengumpulan mahasiswa...";

        const { data: { user }, error: userError } =
    await supabaseClient.auth.getUser();

if (userError || !user) {
    throw new Error("Sesi pengguna tidak ditemukan.");
}

// Ambil tugas yang dibuat oleh dosen yang sedang login
const { data: daftarTugasDosen, error: tugasError } =
    await supabaseClient
        .from("assignments")
        .select("id")
        .eq("created_by", user.id);

if (tugasError) throw tugasError;

if (!daftarTugasDosen || daftarTugasDosen.length === 0) {
    wadah.textContent = "Belum ada tugas yang dibuat.";
    return;
}

const idTugasDosen = daftarTugasDosen.map(tugas => tugas.id);

// Ambil pengumpulan dari tugas milik dosen tersebut
const { data: submissions, error } = await supabaseClient
    .from("submissions")
    .select("id, assignment_id, student_id, file_url, answer, score, feedback, submitted_at")
    .in("assignment_id", idTugasDosen)
    .order("submitted_at", { ascending: false });

if (error) throw error;

if (!submissions || submissions.length === 0) {
    wadah.textContent = "Belum ada mahasiswa yang mengumpulkan tugas.";
    return;
}

        const studentIds = [...new Set(submissions.map(item => item.student_id))];
        const assignmentIds = [...new Set(submissions.map(item => item.assignment_id))];

        const { data: profiles, error: profileError } = await supabaseClient
            .from("profiles")
            .select("id, full_name, class_name")
            .in("id", studentIds);

        if (profileError) throw profileError;

        const { data: assignments, error: assignmentError } = await supabaseClient
            .from("assignments")
            .select("id, title, course_id")
            .in("id", assignmentIds);

        if (assignmentError) throw assignmentError;

        const courseIds = [...new Set(assignments.map(item => item.course_id))];

        const { data: courses, error: courseError } = await supabaseClient
            .from("courses")
            .select("id, course_name")
            .in("id", courseIds);

        if (courseError) throw courseError;

        wadah.innerHTML = "";

        for (const item of submissions) {
            const mahasiswa = profiles.find(p => p.id === item.student_id);
            const tugas = assignments.find(a => a.id === item.assignment_id);
            const mataKuliah = courses.find(c => c.id === tugas?.course_id);

            const kartu = document.createElement("div");
            kartu.className = "task-card";

            const nama = document.createElement("h3");
            nama.textContent = mahasiswa?.full_name || "Nama tidak tersedia";

            const kelas = document.createElement("p");
            kelas.textContent = "Kelas: " + (mahasiswa?.class_name || "-");

            const judulTugas = document.createElement("p");
            judulTugas.textContent = "Tugas: " + (tugas?.title || "-");

            const namaMK = document.createElement("p");
            namaMK.textContent = "Mata Kuliah: " + (mataKuliah?.course_name || "-");

            const waktu = document.createElement("p");
            waktu.textContent = "Dikumpulkan: " +
                (item.submitted_at
                    ? new Date(item.submitted_at).toLocaleString("id-ID")
                    : "-");

            const jawaban = document.createElement("p");
            jawaban.textContent = "Keterangan: " + (item.answer || "-");

            kartu.append(nama, kelas, judulTugas, namaMK, waktu, jawaban);

            if (item.file_url) {
                const { data: fileData, error: fileError } =
                    await supabaseClient.storage
                        .from("tugas-perkuliahan")
                        .createSignedUrl(item.file_url, 60);

                if (fileError) {
                    console.error("Gagal membuat tautan file:", fileError);
                }

                if (fileData?.signedUrl) {
                    const tautan = document.createElement("a");
                    tautan.href = fileData.signedUrl;
                    tautan.target = "_blank";
                    tautan.rel = "noopener noreferrer";
                    tautan.textContent = "Lihat / Unduh File Tugas";
                    kartu.appendChild(tautan);
                } else {
                    const infoFile = document.createElement("p");
                    infoFile.textContent = "File tidak dapat diakses.";
                    kartu.appendChild(infoFile);
                }
            }

            const pembatas = document.createElement("hr");

            const judulPenilaian = document.createElement("h4");
            judulPenilaian.textContent = "Penilaian Tugas";

            const nilaiSaatIni = document.createElement("p");
            nilaiSaatIni.textContent = "Nilai saat ini: " +
                (item.score !== null ? item.score : "Belum dinilai");

            const feedbackSaatIni = document.createElement("p");
            feedbackSaatIni.textContent = "Umpan Balik: " +
                (item.feedback || "Belum ada umpan balik.");

            const labelNilai = document.createElement("label");
            labelNilai.textContent = "Nilai (0–100)";

            const inputNilai = document.createElement("input");
            inputNilai.type = "number";
            inputNilai.min = "0";
            inputNilai.max = "100";
            inputNilai.step = "1";
            inputNilai.placeholder = "Masukkan nilai";
            inputNilai.value = item.score !== null ? item.score : "";

            const labelFeedback = document.createElement("label");
            labelFeedback.textContent = "Umpan Balik";

            const inputFeedback = document.createElement("textarea");
            inputFeedback.placeholder = "Tuliskan catatan atau evaluasi untuk mahasiswa...";
            inputFeedback.value = item.feedback || "";

            const tombolNilai = document.createElement("button");
            tombolNilai.type = "button";
            tombolNilai.textContent = "Simpan Penilaian";

            tombolNilai.addEventListener("click", async () => {
                const nilai = inputNilai.value.trim();
                const feedback = inputFeedback.value.trim();

                if (nilai === "" || Number(nilai) < 0 || Number(nilai) > 100) {
                    alert("Masukkan nilai antara 0 sampai 100.");
                    return;
                }

                tombolNilai.disabled = true;
                tombolNilai.textContent = "Menyimpan...";

                try {
                    const { error: nilaiError } = await supabaseClient.rpc(
                        "beri_nilai_pengumpulan",
                        {
                            p_submission_id: item.id,
                            p_score: Number(nilai),
                            p_feedback: feedback
                        }
                    );

                    if (nilaiError) throw nilaiError;

                    alert("Penilaian berhasil disimpan.");
                    await muatPengumpulanDosen();
                    

                } catch (error) {
                    console.error("Gagal menyimpan penilaian:", error);
                    alert("Gagal menyimpan penilaian: " + error.message);
                    tombolNilai.disabled = false;
                    tombolNilai.textContent = "Simpan Penilaian";
                }
            });

            kartu.append(
                pembatas,
                judulPenilaian,
                nilaiSaatIni,
                feedbackSaatIni,
                labelNilai,
                inputNilai,
                labelFeedback,
                inputFeedback,
                tombolNilai
            );

            wadah.appendChild(kartu);
        }

    } catch (error) {
        console.error("Gagal memuat pengumpulan dosen:", error);
        wadah.textContent = "Gagal memuat pengumpulan: " + error.message;
    }
}

async function muatRolePenggunaMAT() {
    const { data: { user }, error: userError } =
        await supabaseClient.auth.getUser();

    if (userError || !user) {
        throw new Error("Sesi pengguna tidak ditemukan.");
    }

    const { data, error } = await supabaseClient
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

    if (error) throw error;

    if (!["mahasiswa", "dosen", "admin"].includes(data.role)) {
        throw new Error("Jenis akun tidak dikenali.");
    }

    rolePenggunaMAT = data.role;
    aturMenuBerdasarkanRole();
    
    // =====================================
// TAMPILAN DASHBOARD BERDASARKAN ROLE
// =====================================

const dashboardMahasiswa = document.getElementById("dashboardMahasiswa");
const dashboardDosen = document.getElementById("dashboardDosen");
const dashboardAdmin = document.getElementById("dashboardAdmin");

if (dashboardMahasiswa) {
    dashboardMahasiswa.style.display =
        rolePenggunaMAT === "mahasiswa" ? "block" : "none";
}

if (dashboardDosen) {
    dashboardDosen.style.display =
        rolePenggunaMAT === "dosen" ? "block" : "none";
}

if (dashboardAdmin) {
    dashboardAdmin.style.display =
        rolePenggunaMAT === "admin" ? "block" : "none";
}

    document.getElementById("areaDosenTugas").style.display =
        rolePenggunaMAT === "dosen" ? "block" : "none";

    document.getElementById("areaMahasiswaTugas").style.display =
        rolePenggunaMAT === "mahasiswa" ? "block" : "none";

    document.getElementById("areaAdminMAT").style.display =
        rolePenggunaMAT === "admin" ? "block" : "none";

   // MEMUAT DASHBOARD BERDASARKAN ROLE
if (rolePenggunaMAT === "admin") {
    await muatDaftarPenggunaMAT();
}

if (rolePenggunaMAT === "dosen") {
    await muatTugasDashboardDosen();
    await muatStatistikDashboardDosen();
    await muatPengumpulanDashboardDosen();
    await muatJadwalDashboardDosen();
    await muatCatatanDashboardDosen();
}

if (rolePenggunaMAT === "mahasiswa") {
    await muatRingkasanTugasPerkuliahanMahasiswa();
}
}

// =====================================
// RINGKASAN TUGAS PERKULIAHAN MAHASISWA
// =====================================
async function muatRingkasanTugasPerkuliahanMahasiswa() {
    const wadah = document.getElementById(
        "dashboardDaftarTugasPerkuliahan"
    );

    try {
        const { data: { user }, error: userError } =
            await supabaseClient.auth.getUser();

        if (userError || !user) {
            throw new Error("Sesi mahasiswa tidak ditemukan.");
        }

        // Mengambil tugas yang dapat diakses mahasiswa
        const { data: assignments, error: assignmentError } =
            await supabaseClient
                .from("assignments")
                .select("id, title, description, deadline, created_at")
                .order("created_at", { ascending: false });

        if (assignmentError) throw assignmentError;

        // Mengambil pengumpulan milik mahasiswa
        const { data: submissions, error: submissionError } =
            await supabaseClient
                .from("submissions")
                .select("id, assignment_id, score, feedback, submitted_at")
                .eq("student_id", user.id);

        if (submissionError) throw submissionError;

        const daftarPengumpulan = submissions || [];
        const daftarTugas = assignments || [];

        const jumlahDikumpulkan = daftarTugas.filter(tugas =>
            daftarPengumpulan.some(item =>
                item.assignment_id === tugas.id
            )
        ).length;

        const jumlahDinilai = daftarPengumpulan.filter(item =>
            item.score !== null
        ).length;

        const jumlahElemen = [
            ["jumlahTugasPerkuliahan", daftarTugas.length],
            ["jumlahTugasDikumpulkan", jumlahDikumpulkan],
            ["jumlahTugasDinilai", jumlahDinilai],
            ["jumlahTugasBelumDikumpulkan", daftarTugas.length - jumlahDikumpulkan]
        ];

        jumlahElemen.forEach(([id, jumlah]) => {
            const elemen = document.getElementById(id);
            if (elemen) elemen.textContent = jumlah;
        });

        if (!wadah) return;

        wadah.replaceChildren();

        if (daftarTugas.length === 0) {
            wadah.textContent = "Belum ada tugas perkuliahan.";
            return;
        }

        daftarTugas.forEach(tugas => {
            const pengumpulan = daftarPengumpulan.find(item =>
                item.assignment_id === tugas.id
            );

            const kartu = document.createElement("div");
            kartu.className = "dashboard-task-item";

            const judul = document.createElement("strong");
            judul.textContent = tugas.title;

            const deadline = document.createElement("p");
            deadline.textContent =
                "Deadline: " +
                (tugas.deadline
                    ? new Date(tugas.deadline).toLocaleString("id-ID")
                    : "-");

            const status = document.createElement("p");
            status.textContent = !pengumpulan
                ? "Status: Belum dikumpulkan"
                : pengumpulan.score !== null
                    ? "Status: Sudah dinilai"
                    : "Status: Menunggu penilaian";

            kartu.append(judul, deadline, status);

            if (pengumpulan && pengumpulan.score !== null) {
                const nilai = document.createElement("p");
                nilai.textContent = "Nilai: " + pengumpulan.score;

                const feedback = document.createElement("p");
                feedback.textContent =
                    "Umpan balik: " +
                    (pengumpulan.feedback || "Belum ada umpan balik.");

                kartu.append(nilai, feedback);
            }

            wadah.appendChild(kartu);
        });

    } catch (error) {
        console.error(
            "Gagal memuat ringkasan tugas mahasiswa:",
            error
        );

        if (wadah) {
            wadah.textContent =
                "Gagal memuat tugas perkuliahan: " + error.message;
        }
    }
}

async function muatDaftarPenggunaMAT() {
    const wadah = document.getElementById("daftarPenggunaMAT");

    if (!wadah) return;

    wadah.textContent = "Memuat daftar pengguna...";

    try {
        const { data, error } = await supabaseClient
            .from("profiles")
            .select(`
                id,
                full_name,
                role,
                identity_type,
                identity_number,
                email,
                class_name,
                verification_status
            `)
            .in("role", ["mahasiswa", "dosen"])
            .order("full_name", { ascending: true });

        if (error) throw error;

        wadah.replaceChildren();

        if (!data || data.length === 0) {
            wadah.textContent = "Belum ada akun mahasiswa atau dosen.";
            return;
        }

        const judul = document.createElement("p");
        judul.textContent = `Total pengguna: ${data.length}`;
        wadah.appendChild(judul);

        data.forEach(pengguna => {
            const kartu = document.createElement("div");
            kartu.className = "dashboard-card";

            const nama = document.createElement("h3");
            nama.textContent = pengguna.full_name || "Tanpa nama";

            const peran = document.createElement("p");
            peran.textContent =
                "Jenis akun: " +
                (pengguna.role === "mahasiswa" ? "Mahasiswa" : "Dosen");

            const identitas = document.createElement("p");
            identitas.textContent =
                `${pengguna.identity_type || "Identitas"}: ${pengguna.identity_number || "-"}`;

            const email = document.createElement("p");
            email.textContent = "Email: " + (pengguna.email || "-");

            const kelas = document.createElement("p");
            kelas.textContent = "Kelas: " + (pengguna.class_name || "-");

            const status = document.createElement("p");
            status.textContent =
                "Status akun: " + (pengguna.verification_status || "-");

            kartu.append(
                nama,
                peran,
                identitas,
                email,
                kelas,
                status
            );

            wadah.appendChild(kartu);
        });

    } catch (error) {
        console.error("Gagal memuat daftar pengguna:", error);
        wadah.textContent =
            "Gagal memuat daftar pengguna: " + error.message;
    }
}

// =====================================
// MEMBUAT TUGAS PERKULIAHAN
// =====================================
async function buatTugasPerkuliahan() {
    try {
        const { data: { user }, error: userError } =
            await supabaseClient.auth.getUser();

        if (userError || !user) {
            throw new Error("Sesi pengguna tidak ditemukan.");
        }

        const courseId = document.getElementById(
            "pilihMataKuliahTugas"
        ).value;

        const judul = document.getElementById(
            "judulTugasKuliah"
        ).value.trim();

        const deskripsi = document.getElementById(
            "deskripsiTugasKuliah"
        ).value.trim();

        const deadline = document.getElementById(
            "deadlineTugasKuliah"
        ).value;

        if (!courseId || !judul || !deadline) {
            alert("Mata kuliah, judul, dan batas pengumpulan wajib diisi.");
            return;
        }

        const { error } = await supabaseClient
            .from("assignments")
            .insert({
                course_id: courseId,
                title: judul,
                description: deskripsi,
                deadline: new Date(deadline).toISOString(),
                created_by: user.id
            });

        if (error) throw error;

        alert("Tugas perkuliahan berhasil dibuat.");

        document.getElementById("judulTugasKuliah").value = "";
        document.getElementById("deskripsiTugasKuliah").value = "";
        document.getElementById("deadlineTugasKuliah").value = "";

        await muatHalamanTugasPerkuliahan();

    } catch (error) {
        console.error("Gagal membuat tugas:", error);
        alert("Gagal membuat tugas: " + error.message);
    }
}
window.buatTugasPerkuliahan = buatTugasPerkuliahan;

function bukaFormPengumpulan(assignmentId, assignmentTitle) {
    const wadah = document.getElementById("formPengumpulanTugas");
    if (!wadah) return;

    wadah.innerHTML = "";

    const form = document.createElement("form");
    form.className = "schedule-form";

    const judul = document.createElement("h3");
    judul.textContent = "Kumpulkan Tugas: " + assignmentTitle;

    const labelFile = document.createElement("label");
    labelFile.textContent = "Pilih File Tugas";

    const inputFile = document.createElement("input");
    inputFile.type = "file";
    inputFile.accept = ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx";
    inputFile.required = true;

    const labelJawaban = document.createElement("label");
    labelJawaban.textContent = "Keterangan / Jawaban (Opsional)";

    const inputJawaban = document.createElement("textarea");
    inputJawaban.placeholder = "Tuliskan keterangan jika diperlukan...";

    const tombol = document.createElement("button");
    tombol.type = "submit";
    tombol.textContent = "Kirim Pengumpulan";

    form.append(
        judul,
        labelFile,
        inputFile,
        labelJawaban,
        inputJawaban,
        tombol
    );

    form.addEventListener("submit", async function(event) {
        event.preventDefault();

        const file = inputFile.files[0];
        if (!file) {
            alert("Silakan pilih file tugas terlebih dahulu.");
            return;
        }

        await kirimPengumpulanTugas(
            assignmentId,
            file,
            inputJawaban.value,
            tombol
        );
    });

    wadah.appendChild(form);
}


async function kirimPengumpulanTugas(
    assignmentId,
    file,
    answer,
    tombol
) {
    try {
        const { data: { user }, error: userError } =
            await supabaseClient.auth.getUser();

        if (userError || !user) {
            throw new Error("Silakan login terlebih dahulu.");
        }

        const ekstensi = file.name.split(".").pop().toLowerCase();

        const formatDiizinkan = [
            "pdf", "doc", "docx",
            "ppt", "pptx", "xls", "xlsx"
        ];

        if (!formatDiizinkan.includes(ekstensi)) {
            throw new Error("Format file tidak didukung.");
        }

        if (file.size > 10 * 1024 * 1024) {
            throw new Error("Ukuran file maksimal 10 MB.");
        }

        tombol.disabled = true;
        tombol.textContent = "Mengunggah...";

        const namaAman = file.name
            .replace(/[^a-zA-Z0-9._-]/g, "_");

        const lokasiFile =
            user.id + "/" +
            assignmentId + "/" +
            Date.now() + "_" + namaAman;

        const { error: uploadError } = await supabaseClient
            .storage
            .from("tugas-perkuliahan")
            .upload(lokasiFile, file, {
                upsert: false
            });

        if (uploadError) throw uploadError;

        const { data: pengumpulan, error: cariError } =
            await supabaseClient
                .from("submissions")
                .select("id")
                .eq("assignment_id", assignmentId)
                .eq("student_id", user.id)
                .maybeSingle();

        if (cariError) throw cariError;

        if (pengumpulan) {
            const { error: updateError } =
                await supabaseClient.rpc(
                    "ubah_pengumpulan_mahasiswa",
                    {
                        p_submission_id: pengumpulan.id,
                        p_answer: answer,
                        p_file_url: lokasiFile
                    }
                );

            if (updateError) throw updateError;

        } else {
            const { error: insertError } =
                await supabaseClient
                    .from("submissions")
                    .insert({
                        assignment_id: assignmentId,
                        student_id: user.id,
                        file_url: lokasiFile,
                        answer: answer
                    });

            if (insertError) throw insertError;
        }

        alert("Tugas berhasil dikumpulkan.");

        document.getElementById(
            "formPengumpulanTugas"
        ).innerHTML = "";

        await muatHalamanTugasPerkuliahan();

    } catch (error) {
        console.error("Gagal mengumpulkan tugas:", error);
        alert("Pengumpulan gagal: " + error.message);

    } finally {
        tombol.disabled = false;
        tombol.textContent = "Kirim Pengumpulan";
    }
}


// =====================================
// MEMUAT TUGAS TERBARU DASHBOARD DOSEN
// =====================================
async function muatTugasDashboardDosen() {
    try {
        const { data: { user }, error: userError } =
            await supabaseClient.auth.getUser();

        if (userError || !user) {
            throw new Error("Sesi pengguna tidak ditemukan.");
        }

        const wadah = document.getElementById(
            "dosenDaftarTugas"
        );

        if (!wadah) return;

        const { data, error } = await supabaseClient
            .from("assignments")
            .select("id, title, description, deadline, created_at")
            .eq("created_by", user.id)
            .order("created_at", { ascending: false })
            .limit(5);

        if (error) throw error;

        wadah.innerHTML = "";

        if (!data || data.length === 0) {
            wadah.innerHTML =
                "<p>Belum ada tugas perkuliahan yang dibuat.</p>";
            return;
        }

        data.forEach(tugas => {
            const kartu = document.createElement("div");
            kartu.className = "dosen-tugas-item";

            const judul = document.createElement("strong");
            judul.textContent = tugas.title;

            const deskripsi = document.createElement("p");
            deskripsi.textContent =
                tugas.description || "Tidak ada deskripsi.";

            const deadline = document.createElement("small");
            deadline.textContent =
                "Batas pengumpulan: " +
                new Date(tugas.deadline).toLocaleString("id-ID", {
                    dateStyle: "medium",
                    timeStyle: "short"
                });

            kartu.append(judul, deskripsi, deadline);
            wadah.appendChild(kartu);
        });

    } catch (error) {
        console.error("Gagal memuat tugas dashboard dosen:", error);
    }
}



// =====================================
// STATISTIK DASHBOARD DOSEN
// =====================================
async function muatStatistikDashboardDosen() {
    try {
        const { data: { user }, error: userError } =
            await supabaseClient.auth.getUser();

        if (userError || !user) {
            throw new Error("Sesi pengguna tidak ditemukan.");
        }

        // MENGHITUNG JADWAL DAN MENGAMBIL TUGAS DOSEN
        const [hasilJadwal, hasilTugas] = await Promise.all([
            supabaseClient
                .from("schedules")
                .select("id", { count: "exact", head: true })
                .eq("user_id", user.id),

            supabaseClient
                .from("assignments")
                .select("id")
                .eq("created_by", user.id)
        ]);

        if (hasilJadwal.error) throw hasilJadwal.error;
        if (hasilTugas.error) throw hasilTugas.error;

        const daftarAssignment = hasilTugas.data || [];
        const jumlahTugas = daftarAssignment.length;

        let jumlahPengumpulan = 0;
        let jumlahBelumDinilai = 0;

        // MENGHITUNG PENGUMPULAN MAHASISWA
        if (jumlahTugas > 0) {
            const daftarIdTugas = daftarAssignment.map(
                tugas => tugas.id
            );

            const [hasilPengumpulan, hasilBelumDinilai] =
                await Promise.all([
                    supabaseClient
                        .from("submissions")
                        .select("id", {
                            count: "exact",
                            head: true
                        })
                        .in("assignment_id", daftarIdTugas),

                    supabaseClient
                        .from("submissions")
                        .select("id", {
                            count: "exact",
                            head: true
                        })
                        .in("assignment_id", daftarIdTugas)
                        .is("score", null)
                ]);

            if (hasilPengumpulan.error) {
                throw hasilPengumpulan.error;
            }

            if (hasilBelumDinilai.error) {
                throw hasilBelumDinilai.error;
            }

            jumlahPengumpulan = hasilPengumpulan.count ?? 0;
            jumlahBelumDinilai = hasilBelumDinilai.count ?? 0;
        }

        // MENAMPILKAN STATISTIK
        document.getElementById("dosenTotalJadwal").textContent =
            hasilJadwal.count ?? 0;

        document.getElementById("dosenTotalTugas").textContent =
            jumlahTugas;

        document.getElementById("dosenTotalPengumpulan").textContent =
            jumlahPengumpulan;

        document.getElementById("dosenPerluDinilai").textContent =
            jumlahBelumDinilai;

    } catch (error) {
        console.error("Gagal memuat statistik dosen:", error);
    }
}


// =====================================
// PENGUMPULAN TERBARU DASHBOARD DOSEN
// =====================================
async function muatPengumpulanDashboardDosen() {
    try {
        const wadah = document.getElementById(
            "dosenPengumpulanTerbaru"
        );

        if (!wadah) return;

        const { data: { user }, error: userError } =
            await supabaseClient.auth.getUser();

        if (userError || !user) {
            throw new Error("Sesi pengguna tidak ditemukan.");
        }

        // MENGAMBIL TUGAS YANG DIBUAT DOSEN
        const { data: daftarTugas, error: tugasError } =
            await supabaseClient
                .from("assignments")
                .select("id, title")
                .eq("created_by", user.id);

        if (tugasError) throw tugasError;

        if (!daftarTugas || daftarTugas.length === 0) {
            wadah.textContent = "Belum ada tugas yang dibuat.";
            return;
        }

        const idTugas = daftarTugas.map(tugas => tugas.id);

        // MENGAMBIL PENGUMPULAN MAHASISWA
        const { data: pengumpulan, error: pengumpulanError } =
            await supabaseClient
                .from("submissions")
                .select("id, assignment_id, student_id, submitted_at, score")
                .in("assignment_id", idTugas)
                .order("submitted_at", { ascending: false })
                .limit(5);

        if (pengumpulanError) throw pengumpulanError;

        wadah.innerHTML = "";

        if (!pengumpulan || pengumpulan.length === 0) {
            wadah.textContent =
                "Belum ada mahasiswa yang mengumpulkan tugas.";
            return;
        }

        // MENGAMBIL NAMA MAHASISWA
        const idMahasiswa = [
            ...new Set(pengumpulan.map(item => item.student_id))
        ];

        const { data: profil, error: profilError } =
            await supabaseClient
                .from("profiles")
                .select("id, full_name")
                .in("id", idMahasiswa);

        if (profilError) throw profilError;

        const petaNama = new Map(
            (profil || []).map(item => [
                item.id,
                item.full_name || "Mahasiswa"
            ])
        );

        const petaTugas = new Map(
            daftarTugas.map(item => [item.id, item.title])
        );

        // MENAMPILKAN PENGUMPULAN TERBARU
        pengumpulan.forEach(item => {
            const kartu = document.createElement("div");
            kartu.className = "dosen-pengumpulan-item";

            const nama = document.createElement("strong");
            nama.textContent =
                petaNama.get(item.student_id) || "Mahasiswa";

            const judul = document.createElement("p");
            judul.textContent =
                petaTugas.get(item.assignment_id) || "Tugas Perkuliahan";

            const waktu = document.createElement("small");
            waktu.textContent = item.submitted_at
                ? new Date(item.submitted_at).toLocaleString("id-ID", {
                    dateStyle: "medium",
                    timeStyle: "short"
                })
                : "Waktu tidak tersedia";

            const status = document.createElement("span");
            status.textContent =
                item.score === null || item.score === undefined
                    ? "Belum dinilai"
                    : "Sudah dinilai";

            kartu.append(nama, judul, waktu, status);
            wadah.appendChild(kartu);
        });

    } catch (error) {
        console.error(
            "Gagal memuat pengumpulan dashboard dosen:",
            error
        );
    }
}


 // =====================================
 // JADWAL MENGAJAR DASHBOARD DOSEN
 // =====================================
async function muatJadwalDashboardDosen() {
    try {
        const wadah = document.getElementById(
            "dosenJadwalBerikutnya"
        );

        if (!wadah) return;

        const { data: { user }, error: userError } =
            await supabaseClient.auth.getUser();

        if (userError || !user) {
            throw new Error("Sesi pengguna tidak ditemukan.");
        }

        const { data, error } = await supabaseClient
            .from("schedules")
            .select("id, nama, hari, mulai, selesai, ruang")
            .eq("user_id", user.id);

        if (error) throw error;

        wadah.innerHTML = "";

        if (!data || data.length === 0) {
            wadah.textContent = "Belum ada jadwal mengajar.";
            return;
        }

        const urutanHari = [
            "minggu",
            "senin",
            "selasa",
            "rabu",
            "kamis",
            "jumat",
            "sabtu"
        ];

        const sekarang = new Date();
        const hariSekarang = sekarang.getDay();
        const waktuSekarang =
            sekarang.getHours() * 60 + sekarang.getMinutes();

        function hitungUrutan(jadwal) {
            const hari = String(jadwal.hari || "")
                .toLowerCase()
                .trim();

            const indeksHari = urutanHari.indexOf(hari);

            if (indeksHari === -1) return 999;

            let selisih =
                (indeksHari - hariSekarang + 7) % 7;

            const bagianWaktu = String(jadwal.mulai || "00:00")
                .split(":");

            const menitMulai =
                Number(bagianWaktu[0]) * 60 +
                Number(bagianWaktu[1]);

            if (selisih === 0 && menitMulai < waktuSekarang) {
                selisih = 7;
            }

            return selisih;
        }

        const daftarJadwal = [...data].sort((a, b) => {
            const selisihHari =
                hitungUrutan(a) - hitungUrutan(b);

            if (selisihHari !== 0) return selisihHari;

            return String(a.mulai).localeCompare(
                String(b.mulai)
            );
        }).slice(0, 5);

        daftarJadwal.forEach(jadwal => {
            const kartu = document.createElement("div");
            kartu.className = "dosen-jadwal-item";

            const nama = document.createElement("strong");
            nama.textContent = jadwal.nama || "Mata Kuliah";

            const hari = document.createElement("p");
            hari.textContent = jadwal.hari || "-";

            const waktu = document.createElement("small");
            waktu.textContent =
                (jadwal.mulai || "-").slice(0, 5) +
                " - " +
                (jadwal.selesai || "-").slice(0, 5);

            const ruang = document.createElement("small");
            ruang.textContent =
                "Ruang: " + (jadwal.ruang || "-");

            kartu.append(nama, hari, waktu, ruang);
            wadah.appendChild(kartu);
        });

    } catch (error) {
        console.error(
            "Gagal memuat jadwal dashboard dosen:",
            error
        );
    }
}


// =====================================
// CATATAN AKADEMIK DASHBOARD DOSEN
// =====================================
async function muatCatatanDashboardDosen() {
    try {
        const wadah = document.getElementById(
            "dosenCatatanDashboard"
        );

        if (!wadah) return;

        const { data: { user }, error: userError } =
            await supabaseClient.auth.getUser();

        if (userError || !user) {
            throw new Error("Sesi pengguna tidak ditemukan.");
        }

        const { data, error } = await supabaseClient
            .from("notes")
            .select("id, isi, created_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(5);

        if (error) throw error;

        wadah.innerHTML = "";

        if (!data || data.length === 0) {
            wadah.textContent = "Belum ada catatan akademik.";
            return;
        }

        data.forEach(catatan => {
            const kartu = document.createElement("div");
            kartu.className = "dosen-catatan-item";

            const isi = document.createElement("p");
            isi.textContent = catatan.isi || "Catatan kosong.";

            const tanggal = document.createElement("small");
            tanggal.textContent = catatan.created_at
                ? new Date(catatan.created_at).toLocaleDateString(
                    "id-ID",
                    {
                        day: "numeric",
                        month: "long",
                        year: "numeric"
                    }
                )
                : "Tanggal tidak tersedia";

            kartu.append(isi, tanggal);
            wadah.appendChild(kartu);
        });

    } catch (error) {
        console.error(
            "Gagal memuat catatan dashboard dosen:",
            error
        );
    }
}


// =====================================
// MEMUAT DATA MAT DARI SUPABASE
// =====================================
async function muatDataSupabase() {
    const { data: { user }, error: userError } =
        await supabaseClient.auth.getUser();

    if (userError || !user) {
        throw new Error("Sesi pengguna tidak ditemukan.");
    }

    const role = rolePenggunaMAT;

    let queryTugas = supabaseClient
        .from("tasks")
        .select("*");

    let queryJadwal = supabaseClient
        .from("schedules")
        .select("*");

    const queryCatatan = supabaseClient
        .from("notes")
        .select("*")
        .eq("user_id", user.id);

    if (role !== "admin") {
        queryTugas = queryTugas.eq("user_id", user.id);
        queryJadwal = queryJadwal.eq("user_id", user.id);
    }

    const [hasilTugas, hasilJadwal, hasilCatatan] =
        await Promise.all([
            queryTugas,
            queryJadwal,
            queryCatatan
        ]);

    if (hasilTugas.error) throw hasilTugas.error;
    if (hasilJadwal.error) throw hasilJadwal.error;
    if (hasilCatatan.error) throw hasilCatatan.error;

    let daftarProfil = [];

if (role === "admin") {
    const { data, error } = await supabaseClient
        .from("profiles")
        .select("id, full_name, role");

    if (error) throw error;

    daftarProfil = data || [];
}

const profilPengguna = new Map(
    daftarProfil.map(item => [item.id, item])
);

tugas = (hasilTugas.data || []).map(item => {
    const profil = profilPengguna.get(item.user_id);

    return {
        ...item,
        mataKuliah: item.mata_kuliah,
        pemilikNama: profil?.full_name || "Pengguna MAT",
        pemilikRole: profil?.role || ""
    };
});

jadwal = (hasilJadwal.data || []).map(item => {
    const profil = profilPengguna.get(item.user_id);

    return {
        ...item,
        pemilikNama: profil?.full_name || "Pengguna MAT",
        pemilikRole: profil?.role || ""
    };
});

catatan = hasilCatatan.data || [];
}

// =====================================
// PROFIL PENGGUNA
// =====================================

function ambilDataLogin() {
    const kemungkinanData = [
        "dataPengguna",
        "user",
        "akun",
        "pengguna",
        "profilPengguna",
        "userLogin"
    ];

    for (const kunci of kemungkinanData) {
        const data = JSON.parse(localStorage.getItem(kunci) || "null");

        if (data && typeof data === "object") {
            return data;
        }
    }

    return {};
}

function tampilkanProfilDashboard(data, user) {
    const nama = data.full_name || "Pengguna MAT";
    const role = data.role || rolePenggunaMAT;

    const namaEl = document.getElementById("dashboardProfilNama");
    const roleEl = document.getElementById("dashboardProfilRole");
    const identitasEl = document.getElementById("dashboardProfilNim");
    const labelEl = document.getElementById("dashboardLabelIdentitas");
    const kelasEl = document.getElementById("dashboardProfilKelas");
    const wadahKelas = document.getElementById("dashboardWadahKelas");
    const avatarEl = document.getElementById("dashboardProfilAvatar");

    if (namaEl) namaEl.textContent = nama;
    if (roleEl) {
        roleEl.textContent =
            role === "mahasiswa" ? "Mahasiswa" :
            role === "dosen" ? "Dosen" : "Admin MAT";
    }

    if (avatarEl) {
        avatarEl.textContent = nama.charAt(0).toUpperCase();
    }

    if (labelEl) {
        labelEl.textContent =
            role === "mahasiswa" ? "NIM" :
            role === "dosen" ? "Nomor Identitas Dosen" :
            "Nomor Identitas Admin";
    }

    if (identitasEl) {
        identitasEl.textContent = data.identity_number || "-";
    }

    if (kelasEl) {
        kelasEl.textContent = data.class_name || "-";
    }

    if (wadahKelas) {
        wadahKelas.style.display =
            role === "mahasiswa" ? "block" : "none";
    }
}


async function tampilkanProfil() {
    const { data: { user }, error: userError } =
        await supabaseClient.auth.getUser();

    if (userError || !user) {
        console.error("Data profil tidak ditemukan:", userError);
        return;
    }

    const { data, error } = await supabaseClient
        .from("profiles")
        .select("full_name, role, identity_type, identity_number, email, class_name, verification_status")
        .eq("id", user.id)
        .single();

    if (error || !data) {
        console.error("Gagal memuat profil:", error);
        return;
    }

    const nama = data.full_name || "Pengguna MAT";
    const role = data.role || rolePenggunaMAT;

    const profilNama = document.getElementById("profilNama");
    const avatar = document.getElementById("profilAvatar");
    const profilJenisAkun = document.getElementById("profilJenisAkun");
    const profilRole = document.getElementById("profilRole");
    const labelProfilIdentitas = document.getElementById("labelProfilIdentitas");
    const profilKelas = document.getElementById("profilKelas");
    const profilNim = document.getElementById("profilNim");
    const profilEmail = document.getElementById("profilEmail");
    const wadahProfilKelas = document.getElementById("wadahProfilKelas");
    const profilStatus = document.getElementById("profilStatus");

    if (profilNama) profilNama.textContent = nama;
    if (avatar) avatar.textContent = nama.charAt(0).toUpperCase();

    if (profilJenisAkun) {
        profilJenisAkun.textContent =
            role === "mahasiswa" ? "STUDENT ACCOUNT" :
            role === "dosen" ? "LECTURER ACCOUNT" :
            "ADMINISTRATOR ACCOUNT";
    }

    if (profilRole) {
        profilRole.textContent =
            role === "mahasiswa" ? "Mahasiswa" :
            role === "dosen" ? "Dosen" : "Admin MAT";
    }

    if (labelProfilIdentitas) {
        labelProfilIdentitas.textContent =
            role === "mahasiswa" ? "Nomor Induk Mahasiswa" :
            role === "dosen" ? "Nomor Identitas Dosen" :
            "Nomor Identitas Admin";
    }

    if (profilKelas) {
        profilKelas.textContent =
            role === "mahasiswa" ? data.class_name || "-" : "-";
    }

    if (profilNim) {
        profilNim.textContent = data.identity_number || "-";
    }

    if (profilEmail) {
        profilEmail.textContent = data.email || user.email || "-";
    }

    if (wadahProfilKelas) {
        wadahProfilKelas.style.display =
            role === "mahasiswa" ? "block" : "none";
    }

    if (profilStatus) {
        profilStatus.textContent =
            data.verification_status === "active"
                ? "Pengguna Aktif"
                : "Menunggu Verifikasi";
    }

    const fiturCadangan =
        document.getElementById("fiturCadanganMahasiswa");

    const fiturPemulihan =
        document.getElementById("fiturPemulihanMahasiswa");

    if (fiturCadangan) {
        fiturCadangan.style.display =
            role === "mahasiswa" ? "block" : "none";
    }

    if (fiturPemulihan) {
        fiturPemulihan.style.display =
            role === "mahasiswa" ? "block" : "none";
    }

    // Memperbarui profil singkat dashboard
    if (typeof tampilkanProfilDashboard === "function") {
        tampilkanProfilDashboard(data, user);
    }
}


// =====================================
// DASHBOARD
// =====================================
function updateDashboard() {
    document.getElementById("totalJadwal").textContent = jadwal.length;
    // Menghitung jumlah catatan akademik
const jumlahCatatan = document.getElementById("totalCatatan");

if (jumlahCatatan) {
    jumlahCatatan.textContent = catatan.length;
}

    document.getElementById("totalTugas").textContent =
        tugas.filter(item => !item.selesai).length;

    const hariIni = new Date();
    hariIni.setHours(0, 0, 0, 0);

    const tugasMendatang = tugas.filter(item => {
        if (item.selesai || !item.deadline) return false;

        const batas = new Date(item.deadline + "T00:00:00");
        const selisih = (batas - hariIni) / 86400000;

        return selisih >= 0 && selisih <= 7;
    });

    document.getElementById("totalMendatang").textContent =
        tugasMendatang.length;

    document.getElementById("totalTugasSelesai").textContent =
        tugas.filter(item => item.selesai).length;

    const tugasTerlambat = tugas.filter(item => {
        if (item.selesai || !item.deadline) return false;
        return new Date(item.deadline + "T00:00:00") < hariIni;
    });

    const deadlineDekat = tugas.filter(item => {
        if (item.selesai || !item.deadline) return false;

        const batas = new Date(item.deadline + "T00:00:00");
        const selisih = (batas - hariIni) / 86400000;

        return selisih >= 0 && selisih <= 2;
    });

    document.getElementById("totalTerlambat").textContent =
        tugasTerlambat.length;

    document.getElementById("totalDeadlineDekat").textContent =
        deadlineDekat.length;

    // TUGAS SELESAI
    const wadahSelesai = document.getElementById("tugasSelesai");

    if (wadahSelesai) {
        const selesai = tugas.filter(item => item.selesai);

        wadahSelesai.innerHTML = selesai.length
            ? selesai.map(item => `
                <div class="dashboard-task-item">
                    <strong>${item.nama}</strong>
                    <p>${item.mataKuliah || "-"}</p>
                    <p>${item.deskripsi || "Belum ada deskripsi."}</p>
                </div>
            `).join("")
            : "<p>Belum ada tugas yang diselesaikan.</p>";
    }

 // =====================================
// NOTIFIKASI DEADLINE TUGAS
// =====================================
function tampilkanNotifikasiDeadline() {
    const wadah = document.getElementById("daftarNotifikasi");

    if (!wadah) return;

    const hariIni = new Date();
    hariIni.setHours(0, 0, 0, 0);

    const daftarDeadline = tugas
    .map((item, index) => {
        if (item.selesai || !item.deadline) return null;

        const deadline = new Date(item.deadline + "T00:00:00");

        const selisih = Math.ceil(
            (deadline - hariIni) / 86400000
        );

        return {
            ...item,
            selisih,
            indexTugas: index
        };
    })
    .filter(item => item !== null && item.selisih <= 3)
    .sort((a, b) => a.selisih - b.selisih);
    const jumlah = document.getElementById("jumlahNotifikasi");

if (jumlah) {
    jumlah.textContent = daftarDeadline.length;
}
    wadah.innerHTML = daftarDeadline.length
        ? daftarDeadline.map(item => {
            let pesan = "";
            let kelas = "";

            if (item.selisih < 0) {
                pesan = `Terlambat ${Math.abs(item.selisih)} hari`;
                kelas = "deadline-terlambat";
            } else if (item.selisih === 0) {
                pesan = "Deadline hari ini";
                kelas = "deadline-segera";
            } else {
                pesan = `${item.selisih} hari lagi`;
                kelas = "deadline-aman";
            }

            
            return `
                <div class="notification-item">
                    <div class="notification-info">
                        <strong>${item.nama}</strong>
                        <small>${item.mataKuliah || "-"}</small>
                    </div>

                    <div class="notification-actions">
                        <span class="${kelas}">${pesan}</span>
                        <button type="button" onclick="bukaDetailTugas(${item.indexTugas})">
    Buka Tugas
</button>
                    </div>
                </div>
            `;

        }).join("")
        : "<p>Tidak ada tugas yang mendekati deadline.</p>";
}

    // PROGRESS TUGAS
    const total = tugas.length;
    const jumlahSelesai = tugas.filter(item => item.selesai).length;
    const persentase = total
        ? Math.round(jumlahSelesai / total * 100)
        : 0;

    const progress = document.getElementById("progressTugas");

    if (progress) {
        progress.innerHTML = `
            <p><strong>${persentase}%</strong> tugas selesai</p>
            <div class="progress-track">
                <div class="progress-fill" style="width:${persentase}%"></div>
            </div>
            <small>${jumlahSelesai} dari ${total} tugas telah diselesaikan.</small>
        `;
    }

    // TUGAS MENDATANG
    const wadahMendatang = document.getElementById("tugasMendatang");

    if (wadahMendatang) {
        wadahMendatang.innerHTML = tugasMendatang.length
            ? tugasMendatang.map(item => `
                <div class="dashboard-task-item">
                    <strong>${item.nama}</strong>
                    <p>${item.mataKuliah || "-"}</p>
                    <p>${item.deskripsi || "Belum ada deskripsi."}</p>
                    <small>Deadline: ${item.deadline}</small>
                </div>
            `).join("")
            : "<p>Belum ada tugas mendekati deadline.</p>";
    }

    // JADWAL KULIAH HARI INI
    const wadahJadwalHariIni =
        document.getElementById("jadwalHariIni");

    if (wadahJadwalHariIni) {
        const daftarHari = [
            "Minggu", "Senin", "Selasa", "Rabu",
            "Kamis", "Jumat", "Sabtu"
        ];

        const hariSekarang = daftarHari[new Date().getDay()];

        const jadwalSekarang = jadwal
            .filter(item =>
                (item.hari || "").trim().toLowerCase() ===
                hariSekarang.toLowerCase()
            )
            .sort((a, b) =>
                (a.mulai || "").localeCompare(b.mulai || "")
            );

                wadahJadwalHariIni.innerHTML = jadwalSekarang.length
            ? jadwalSekarang.map(item => `
                <div class="dashboard-task-item">
                    <strong>${item.nama}</strong>
                    <p>Jam: ${item.mulai || "-"} - ${item.selesai || "-"}</p>
                    <p>Dosen: ${item.dosen || "-"}</p>
                    <p>Ruang: ${item.ruang || "-"}</p>
                </div>
            `).join("")
            : `<p>Tidak ada jadwal kuliah hari ${hariSekarang}.</p>`;
    }

    // JALANKAN NOTIFIKASI DEADLINE
    tampilkanNotifikasiDeadline();
}


// =====================================
// JADWAL KULIAH
// =====================================

jadwal = jadwal.map(item => typeof item === "string"
    ? { nama: item, hari: "", mulai: "", selesai: "", dosen: "", ruang: "" }
    : item
);


function tampilkanJadwal() {
    const daftar = document.getElementById("daftarJadwal");
    if (!daftar) return;

    if (!Array.isArray(jadwal) || jadwal.length === 0) {
        daftar.innerHTML = "<p>Belum ada jadwal tersedia.</p>";
        return;
    }

    const role = rolePenggunaMAT;

    daftar.innerHTML = jadwal.map((item) => {
        let judul = item.nama || "Tanpa nama jadwal";

        if (role === "dosen") {
            judul = item.nama || "Jadwal Mengajar";
        }

        return `
            <div class="schedule-item">
                <h3>${judul}</h3>
                <p>Hari: ${item.hari || "-"}</p>
                <p>Waktu: ${item.mulai || "-"} - ${item.selesai || "-"}</p>
                <p>Dosen: ${item.dosen || "-"}</p>
                <p>Ruang: ${item.ruang || "-"}</p>
            </div>
        `;
    }).join("");
}

async function tambahJadwal() {
    const nama = document.getElementById("jadwalInput").value.trim();
    const hari = document.getElementById("hariInput").value;
    const mulai = document.getElementById("jamMulai").value;
    const selesai = document.getElementById("jamSelesai").value;
    const dosen = document.getElementById("dosenInput").value.trim();
    const ruang = document.getElementById("ruangInput").value.trim();

    if (!nama || !hari || !mulai || !selesai || !dosen || !ruang) {
        alert("Lengkapi semua data jadwal.");
        return;
    }

    if (selesai <= mulai) {
        alert("Jam selesai harus lebih akhir dari jam mulai.");
        return;
    }

    const { data: { user }, error: userError } =
        await supabaseClient.auth.getUser();

    if (userError || !user) {
        alert("Sesi login tidak ditemukan.");
        return;
    }

    const dataJadwal = {
        user_id: user.id,
        nama,
        hari,
        mulai,
        selesai,
        dosen,
        ruang
    };

    const sedangEdit = Boolean(window.editJadwalId);

    let hasil;

    if (sedangEdit) {
        hasil = await supabaseClient
            .from("schedules")
            .update(dataJadwal)
            .eq("id", window.editJadwalId)
            .eq("user_id", user.id);
    } else {
        hasil = await supabaseClient
            .from("schedules")
            .insert([dataJadwal]);
    }

    if (hasil.error) {
        alert("Gagal menyimpan jadwal: " + hasil.error.message);
        return;
    }

    window.editJadwalId = null;

    catatAktivitas(
        sedangEdit
            ? `Mengubah jadwal "${nama}"`
            : `Menambahkan jadwal "${nama}"`
    );

    document.getElementById("jadwalInput").value = "";
    document.getElementById("hariInput").value = "";
    document.getElementById("jamMulai").value = "";
    document.getElementById("jamSelesai").value = "";
    document.getElementById("dosenInput").value = "";
    document.getElementById("ruangInput").value = "";

    await muatDataSupabase();
tampilkanJadwal();
updateDashboard();
tampilkanKalender();
window.perbaruiKalenderMiniDashboard?.();
}

async function hapusJadwal(index) {
    const item = jadwal[index];

    if (!item || !item.id) {
        alert("ID jadwal tidak ditemukan.");
        return;
    }

    if (!confirm(`Yakin ingin menghapus jadwal "${item.nama}"?`)) {
        return;
    }

    const { data: { user }, error: userError } =
        await supabaseClient.auth.getUser();

    if (userError || !user) {
        alert("Sesi login tidak ditemukan.");
        return;
    }

    const { error } = await supabaseClient
        .from("schedules")
        .delete()
        .eq("id", item.id)
        .eq("user_id", user.id);

    if (error) {
        alert("Gagal menghapus jadwal: " + error.message);
        return;
    }

    catatAktivitas(`Menghapus jadwal "${item.nama}"`);

    await muatDataSupabase();
tampilkanJadwal();
updateDashboard();
tampilkanKalender();
window.perbaruiKalenderMiniDashboard?.();
}
window.tambahJadwal = tambahJadwal;


function editJadwal(index) {
    const item = jadwal[index];

    if (!item || !item.id) {
        alert("ID jadwal tidak ditemukan.");
        return;
    }

    document.getElementById("jadwalInput").value = item.nama;
    document.getElementById("hariInput").value = item.hari;
    document.getElementById("jamMulai").value = item.mulai;
    document.getElementById("jamSelesai").value = item.selesai;
    document.getElementById("dosenInput").value = item.dosen;
    document.getElementById("ruangInput").value = item.ruang;

    window.editJadwalId = item.id;

    bukaHalaman("jadwal");
}

const namaBulanKalender = [
    "Januari", "Februari", "Maret", "April",
    "Mei", "Juni", "Juli", "Agustus",
    "September", "Oktober", "November", "Desember"
];

function formatTanggalKalender(tanggal) {
    const tahun = tanggal.getFullYear();
    const bulan = String(tanggal.getMonth() + 1).padStart(2, "0");
    const hari = String(tanggal.getDate()).padStart(2, "0");

    return `${tahun}-${bulan}-${hari}`;
}

function tampilkanKalender() {
    const wadah = document.getElementById("isiKalender");
    const judul = document.getElementById("judulBulanKalender");

    if (!wadah || !judul) return;

    const tahun = tanggalKalender.getFullYear();
    const bulan = tanggalKalender.getMonth();

    judul.textContent = `${namaBulanKalender[bulan]} ${tahun}`;

    const hariPertama = new Date(tahun, bulan, 1);
    const jumlahHari = new Date(tahun, bulan + 1, 0).getDate();

    // Senin = 0, Minggu = 6
    const posisiAwal = (hariPertama.getDay() + 6) % 7;

    let isi = "";

    for (let i = 0; i < posisiAwal; i++) {
        isi += `<div class="calendar-empty"></div>`;
    }

    const hariIni = formatTanggalKalender(new Date());

    for (let tanggal = 1; tanggal <= jumlahHari; tanggal++) {
        const tanggalObjek = new Date(tahun, bulan, tanggal);
        const tanggalString = formatTanggalKalender(tanggalObjek);

        const namaHari = [
            "Minggu", "Senin", "Selasa", "Rabu",
            "Kamis", "Jumat", "Sabtu"
        ][tanggalObjek.getDay()];

        const adaJadwal = jadwal.some(item =>
    (item.hari || "").trim().toLowerCase() ===
    namaHari.toLowerCase()
);

const adaTugas =
    rolePenggunaMAT === "mahasiswa" &&
    tugas.some(item => item.deadline === tanggalString);

        const kelasHariIni =
            tanggalString === hariIni ? "is-today" : "";

        const kelasDipilih =
            tanggalString === formatTanggalKalender(tanggalDipilihKalender)
                ? "is-selected"
                : "";

        isi += `
            <button
                type="button"
                class="calendar-day ${kelasHariIni} ${kelasDipilih}"
                onclick="pilihTanggalKalender('${tanggalString}')"
            >
                <span class="calendar-day-number">${tanggal}</span>

                <span class="calendar-markers">
                    ${adaJadwal ? '<i class="marker-schedule"></i>' : ""}
                    ${adaTugas ? '<i class="marker-task"></i>' : ""}
                </span>
            </button>
        `;
    }

    wadah.innerHTML = isi;

tampilkanAgendaKalender();
tampilkanJadwalMingguan();
tampilkanKalenderBulanan();
perbaruiTotalKegiatanKalender();
}

function pilihTanggalKalender(tanggal) {
    tanggalDipilihKalender = new Date(tanggal + "T00:00:00");

    // Sesuaikan bulan kalender dengan tanggal yang dipilih
    tanggalKalender = new Date(
        tanggalDipilihKalender.getFullYear(),
        tanggalDipilihKalender.getMonth(),
        1
    );

    // Sesuaikan awal minggu berdasarkan tanggal terpilih
    const hari = tanggalDipilihKalender.getDay();
    const selisihSenin = hari === 0 ? -6 : 1 - hari;

    tanggalAwalMinggu = tanggalDenganSelisih(
        tanggalDipilihKalender,
        selisihSenin
    );

    tampilkanKalender();
}


function tampilkanAgendaKalender() {
    const wadah = document.getElementById("daftarAgendaKalender");
    const judul = document.getElementById("judulDetailKalender");
    const inputCari = document.getElementById("cariAgendaKalender");

    if (!wadah || !judul) return;

    const tanggal = formatTanggalKalender(tanggalDipilihKalender);

    const namaHari = [
        "Minggu", "Senin", "Selasa", "Rabu",
        "Kamis", "Jumat", "Sabtu"
    ][tanggalDipilihKalender.getDay()];

    judul.textContent = tanggalDipilihKalender.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });

    const kataKunci = (inputCari?.value || "").trim().toLowerCase();

    const jadwalHari = jadwal.filter(item =>
        (item.hari || "").trim().toLowerCase() === namaHari.toLowerCase() &&
        (item.nama || "").toLowerCase().includes(kataKunci)
    );

    const tugasHari = rolePenggunaMAT === "mahasiswa"
    ? tugas.filter(item =>
        item.deadline === tanggal &&
        (
            (item.nama || "").toLowerCase().includes(kataKunci) ||
            (item.mataKuliah || "").toLowerCase().includes(kataKunci)
        )
    )
    : [];

    let isi = "";

    jadwalHari.forEach(item => {
        isi += `
            <div class="dashboard-task-item agenda-jadwal">
                <span class="agenda-label">
    ${rolePenggunaMAT === "dosen" ? "JADWAL MENGAJAR" :
      rolePenggunaMAT === "admin" ? "PEMANTAUAN JADWAL" :
      "JADWAL KULIAH"}
</span>
                <strong>📘 ${item.nama}</strong>
                <p>Waktu: ${item.mulai || "-"} - ${item.selesai || "-"}</p>
                <p>Dosen: ${item.dosen || "-"}</p>
                <p>Ruang: ${item.ruang || "-"}</p>
            </div>
        `;
    });

    tugasHari.forEach(item => {
        isi += `
            <div class="dashboard-task-item agenda-tugas">
                <span class="agenda-label">DEADLINE TUGAS</span>
                <strong>📝 ${item.nama}</strong>
                <p>Mata Kuliah: ${item.mataKuliah || "-"}</p>
                <p>Status: ${item.selesai ? "Selesai" : "Belum Selesai"}</p>
            </div>
        `;
    });

   if (isi) {
    wadah.innerHTML = isi;
} else {
    wadah.innerHTML = `
        <div class="agenda-empty">
            <div class="agenda-empty-icon">📅</div>
            <strong>Belum Ada Kegiatan</strong>
            <p>
                ${kataKunci
                    ? "Tidak ada agenda yang cocok dengan pencarian."
                    : "Belum ada jadwal kuliah atau deadline tugas pada tanggal ini."}
            </p>
        </div>
    `;
}
}

document.getElementById("cariAgendaKalender")?.addEventListener("input", () => {
    tampilkanAgendaKalender();
});


// =====================================
// NAVIGASI KALENDER BULANAN
// =====================================

// Bulan sebelumnya
document.getElementById("bulanSebelumnya")?.addEventListener("click", () => {
    tanggalKalender.setDate(1);
    tanggalKalender.setMonth(tanggalKalender.getMonth() - 1);

    tanggalDipilihKalender = new Date(
        tanggalKalender.getFullYear(),
        tanggalKalender.getMonth(),
        1
    );

    const hari = tanggalDipilihKalender.getDay();
    const selisihSenin = hari === 0 ? -6 : 1 - hari;

    tanggalAwalMinggu = tanggalDenganSelisih(
        tanggalDipilihKalender,
        selisihSenin
    );

    tampilkanKalender();
});

// Bulan berikutnya
document.getElementById("bulanBerikutnya")?.addEventListener("click", () => {
    tanggalKalender.setDate(1);
    tanggalKalender.setMonth(tanggalKalender.getMonth() + 1);

    tanggalDipilihKalender = new Date(
        tanggalKalender.getFullYear(),
        tanggalKalender.getMonth(),
        1
    );

    const hari = tanggalDipilihKalender.getDay();
    const selisihSenin = hari === 0 ? -6 : 1 - hari;

    tanggalAwalMinggu = tanggalDenganSelisih(
        tanggalDipilihKalender,
        selisihSenin
    );

    tampilkanKalender();
});

// =====================================
// KALENDER MINGGUAN DAN BULANAN MAT
// =====================================

let tanggalKalender = new Date();
let tanggalDipilihKalender = new Date();

let tanggalAwalMinggu = (() => {
    const tanggal = new Date();
    const selisih = (tanggal.getDay() + 6) % 7;

    tanggal.setDate(tanggal.getDate() - selisih);
    tanggal.setHours(0, 0, 0, 0);

    return tanggal;
})();

function tanggalDenganSelisih(tanggal, selisih) {
    const hasil = new Date(tanggal);
    hasil.setDate(hasil.getDate() + selisih);
    hasil.setHours(0, 0, 0, 0);
    return hasil;
}

function formatTanggalPendek(tanggal) {
    return tanggal.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short"
    });
}

const namaHariMingguan = [
    "Senin", "Selasa", "Rabu", "Kamis",
    "Jumat", "Sabtu", "Minggu"
];


function tampilkanJadwalMingguan() {
    const grid = document.getElementById("weeklyCalendarGrid");
    const label = document.getElementById("weeklyRangeLabel");

    const konversiMenit = (waktu) => {
        if (!waktu) return NaN;

        const [jam, menit] = String(waktu).trim().split(":").map(Number);

        if (!Number.isFinite(jam) || !Number.isFinite(menit)) {
            return NaN;
        }

        return jam * 60 + menit;
    };
  
    if (!grid) return;

    const tanggalAkhir = tanggalDenganSelisih(tanggalAwalMinggu, 6);

    if (label) {
        label.textContent =
            `${formatTanggalPendek(tanggalAwalMinggu)} – ${formatTanggalPendek(tanggalAkhir)}, ${tanggalAkhir.getFullYear()}`;
    }

    let isi = `
        <div class="weekly-time-label">Waktu</div>
    `;

    for (let i = 0; i < 7; i++) {
        const tanggal = tanggalDenganSelisih(tanggalAwalMinggu, i);

        isi += `
            <div class="weekly-day-header">
                <strong>${namaHariMingguan[i]}</strong>
                <span>${formatTanggalPendek(tanggal)}</span>
            </div>
        `;
    }

    // Baris waktu setiap 30 menit
for (let menit = 7 * 60; menit < 19 * 60; menit += 30) {
    const jam = Math.floor(menit / 60);
    const menitSisa = menit % 60;

    const labelWaktu =
        `${String(jam).padStart(2, "0")}.${String(menitSisa).padStart(2, "0")}`;

    const baris = Math.floor((menit - 7 * 60) / 30) + 2;

    isi += `
        <div
            class="weekly-time-label"
            style="grid-column:1;grid-row:${baris};">
            ${labelWaktu}
        </div>
    `;

    for (let hari = 0; hari < 7; hari++) {
        isi += `
            <div
                class="weekly-empty-cell"
                style="grid-column:${hari + 2};grid-row:${baris};">
            </div>
        `;
    }
}

    // Jadwal kuliah
    console.log("DATA JADWAL KALENDER:", jadwal);
console.log("JUMLAH JADWAL KALENDER:", jadwal.length);
    
    jadwal.forEach(item => {
        const indeksHari = namaHariMingguan.findIndex(
            nama => nama.toLowerCase() ===
            (item.hari || "").trim().toLowerCase()
        );

        if (indeksHari === -1 || !item.mulai || !item.selesai) return;

        const mulai = konversiMenit(item.mulai);
        const selesai = konversiMenit(item.selesai);

        const batasMulai = 7 * 60;
        const batasSelesai = 19 * 60;

        if (selesai <= mulai || selesai <= batasMulai || mulai >= batasSelesai) {
            return;
        }

        const menitMulai = Math.max(mulai, batasMulai);
        const menitSelesai = Math.min(selesai, batasSelesai);

        const barisMulai =
    Math.floor((menitMulai - 7 * 60) / 30) + 2;

const durasiBaris = Math.max(
    1,
    Math.ceil((menitSelesai - menitMulai) / 30)
);

        isi += `
            <div
                class="weekly-event schedule-event"
                style="
                    grid-column:${indeksHari + 2};
                    grid-row:${barisMulai} / span ${durasiBaris};
                "
                title="${item.nama || "Jadwal Kuliah"}"
            >
                <strong>▣ ${item.nama || "Mata Kuliah"}</strong>
                <span>◷ ${item.mulai} – ${item.selesai}</span>
                <span>⌖ ${item.ruang || "Ruang belum diatur"}</span>
            </div>
        `;
    });

    
 // Tugas berdasarkan tanggal deadline
if (rolePenggunaMAT === "mahasiswa") {
    const tugasPerHari = Array.from({ length: 7 }, () => []);

    tugas.forEach(item => {
        if (!item.deadline) return;

        const tanggalTugas = new Date(item.deadline + "T00:00:00");

        const selisihHari = Math.round(
            (tanggalTugas - tanggalAwalMinggu) / 86400000
        );

        if (selisihHari < 0 || selisihHari > 6) return;

        tugasPerHari[selisihHari].push(item);
    });

    tugasPerHari.forEach((daftarTugas, indeksHari) => {
        if (daftarTugas.length === 0) return;

        isi += `
            <div
                class="weekly-event task-event"
                style="grid-column:${indeksHari + 2};grid-row:26;"
                title="${daftarTugas.length} Deadline Tugas"
            >
                <strong>▤ Deadline (${daftarTugas.length})</strong>

                ${daftarTugas.map(item => `
                    <span>
                        ${item.nama || "Tugas"}
                        — ${item.selesai ? "Selesai" : "Belum selesai"}
                    </span>
                `).join("")}
            </div>
        `;
    });
}

    grid.innerHTML = isi;
    perbaruiTotalKegiatanKalender();
}

function tampilkanKalenderBulanan() {
    const grid = document.getElementById("monthlyAgendaGrid");
    if (!grid) return;

    const tahun = tanggalKalender.getFullYear();
    const bulan = tanggalKalender.getMonth();

    const hariPertama = new Date(tahun, bulan, 1);
    const jumlahHari = new Date(tahun, bulan + 1, 0).getDate();
    const posisiAwal = (hariPertama.getDay() + 6) % 7;

    const hariIni = formatTanggalKalender(new Date());
    const tanggalDipilih = formatTanggalKalender(tanggalDipilihKalender);

    let isi = `
        <div class="monthly-day-name">Sen</div>
        <div class="monthly-day-name">Sel</div>
        <div class="monthly-day-name">Rab</div>
        <div class="monthly-day-name">Kam</div>
        <div class="monthly-day-name">Jum</div>
        <div class="monthly-day-name">Sab</div>
        <div class="monthly-day-name">Min</div>
    `;

    // Ruang kosong sebelum tanggal pertama
    for (let i = 0; i < posisiAwal; i++) {
        isi += `<div class="monthly-empty-day"></div>`;
    }

    // Tampilkan tanggal dalam bulan aktif
    for (let tanggal = 1; tanggal <= jumlahHari; tanggal++) {
        const tanggalObjek = new Date(tahun, bulan, tanggal);
        const tanggalString = formatTanggalKalender(tanggalObjek);

        const namaHari = namaHariMingguan[
            (tanggalObjek.getDay() + 6) % 7
        ];

        // Penanda jadwal kuliah
        const adaJadwal = jadwal.some(item =>
            (item.hari || "").trim().toLowerCase() ===
            namaHari.toLowerCase()
        );

       // Penanda deadline tugas khusus mahasiswa
const adaTugas =
    rolePenggunaMAT === "mahasiswa" &&
    tugas.some(item => item.deadline === tanggalString);
        

        // Status tanggal
        const kelasHariIni =
            tanggalString === hariIni ? "today" : "";

        const kelasDipilih =
            tanggalString === tanggalDipilih ? "selected" : "";

        isi += `
            <button
                type="button"
                class="monthly-day ${kelasHariIni} ${kelasDipilih}"
                onclick="pilihTanggalKalender('${tanggalString}')"
            >
                <strong>${tanggal}</strong>

                <span class="monthly-markers">
                    ${adaJadwal ? '<i class="marker-schedule"></i>' : ""}
                    ${adaTugas ? '<i class="marker-task"></i>' : ""}
                </span>
            </button>
        `;
    }

    grid.innerHTML = isi;
}

function perbaruiTotalKegiatanKalender() {
    const total = document.getElementById("totalKegiatanKalender");
    if (!total) return;

    const tahun = tanggalKalender.getFullYear();
    const bulan = tanggalKalender.getMonth();

    // Hitung jumlah hari dalam bulan aktif
    const jumlahHari = new Date(tahun, bulan + 1, 0).getDate();

    // Hitung jadwal kuliah berdasarkan hari yang ada dalam bulan
    let totalJadwal = 0;

    const namaHari = [
        "Minggu", "Senin", "Selasa", "Rabu",
        "Kamis", "Jumat", "Sabtu"
    ];

    jadwal.forEach(item => {
        for (let tanggal = 1; tanggal <= jumlahHari; tanggal++) {
            const tanggalObjek = new Date(tahun, bulan, tanggal);
            const hari = namaHari[tanggalObjek.getDay()];

            if (
                (item.hari || "").trim().toLowerCase() ===
                hari.toLowerCase()
            ) {
                totalJadwal++;
            }
        }
    });

    // Hitung deadline tugas pada bulan aktif
    const totalTugas = tugas.filter(item => {
        if (!item.deadline) return false;

        const tanggalDeadline = new Date(item.deadline + "T00:00:00");

        return (
            tanggalDeadline.getFullYear() === tahun &&
            tanggalDeadline.getMonth() === bulan
        );
    }).length;

    total.textContent = `${totalJadwal + totalTugas} Agenda`;
}

// =====================================
// NAVIGASI KALENDER MINGGUAN
// =====================================

// Minggu sebelumnya
document.getElementById("weeklyPrev")?.addEventListener("click", () => {
    tanggalDipilihKalender = tanggalDenganSelisih(
        tanggalDipilihKalender,
        -7
    );

    tanggalAwalMinggu = tanggalDenganSelisih(
        tanggalAwalMinggu,
        -7
    );

    tanggalKalender = new Date(
        tanggalDipilihKalender.getFullYear(),
        tanggalDipilihKalender.getMonth(),
        1
    );

    tampilkanKalender();
});

// Minggu berikutnya
document.getElementById("weeklyNext")?.addEventListener("click", () => {
    tanggalDipilihKalender = tanggalDenganSelisih(
        tanggalDipilihKalender,
        7
    );

    tanggalAwalMinggu = tanggalDenganSelisih(
        tanggalAwalMinggu,
        7
    );

    tanggalKalender = new Date(
        tanggalDipilihKalender.getFullYear(),
        tanggalDipilihKalender.getMonth(),
        1
    );

    tampilkanKalender();
});

// =====================================
// PILIHAN TAMPILAN KALENDER
// =====================================

// Tampilan mingguan
document.getElementById("weeklyViewWeekly")?.addEventListener("click", () => {
    document.getElementById("weeklyCalendarView").hidden = false;
    document.getElementById("monthlyAgendaView").hidden = true;

    document.getElementById("weeklyViewWeekly").classList.add("active");
    document.getElementById("weeklyViewMonthly").classList.remove("active");

    tampilkanJadwalMingguan();
    tampilkanAgendaKalender();
});

// Tampilan bulanan
document.getElementById("weeklyViewMonthly")?.addEventListener("click", () => {
    document.getElementById("weeklyCalendarView").hidden = true;
    document.getElementById("monthlyAgendaView").hidden = false;

    document.getElementById("weeklyViewMonthly").classList.add("active");
    document.getElementById("weeklyViewWeekly").classList.remove("active");

    tampilkanKalenderBulanan();
    tampilkanAgendaKalender();
});

// =====================================
// MANAJEMEN TUGAS
// =====================================

tugas = tugas.map(item => typeof item === "string"
    ? { nama: item, mataKuliah: "", deadline: "", prioritas: "Sedang", selesai: false }
    : item
);

function perbaruiFilterMataKuliah() {
    const filter = document.getElementById("filterMataKuliah");

    if (!filter) return;
    const pilihanSebelumnya = filter.value;

    const daftarMataKuliah = [
        ...new Set(
            tugas
                .map(item => (item.mataKuliah || "").trim())
                .filter(nama => nama !== "")
        )
    ].sort((a, b) => a.localeCompare(b, "id"));

    filter.innerHTML = "";

    const semua = document.createElement("option");
    semua.value = "semua";
    semua.textContent = "Semua Mata Kuliah";
    filter.appendChild(semua);

    daftarMataKuliah.forEach(nama => {
        const pilihan = document.createElement("option");
        pilihan.value = nama;
        pilihan.textContent = nama;
        filter.appendChild(pilihan);
    });

    filter.value = daftarMataKuliah.includes(pilihanSebelumnya)
        ? pilihanSebelumnya
        : "semua";
}

function tampilkanTugas() {
    const daftar = document.getElementById("daftarTugas");
    const pencarian = document.getElementById("cariTugas");
    const filter = document.getElementById("filterStatusTugas");
    const pengurutan = document.getElementById("urutkanTugas");
        const filterPrioritas = document.getElementById("filterPrioritasTugas");
        const filterMataKuliah = document.getElementById("filterMataKuliah");
        

    if (!daftar) return;


perbaruiFilterMataKuliah();

const totalEl = document.getElementById("ringkasanTotal");
const aktifEl = document.getElementById("ringkasanAktif");
const selesaiEl = document.getElementById("ringkasanSelesai");

if (totalEl) totalEl.textContent = tugas.length;

if (aktifEl) {
    aktifEl.textContent = tugas.filter(item => !item.selesai).length;
}

if (selesaiEl) {
    selesaiEl.textContent = tugas.filter(item => item.selesai).length;
    // PROGRESS PENYELESAIAN TUGAS
const jumlahSelesai = tugas.filter(item => item.selesai).length;
const totalTugas = tugas.length;

const persentase = totalTugas > 0
    ? Math.round((jumlahSelesai / totalTugas) * 100)
    : 0;

const teksProgress = document.getElementById("persentaseTugas");
const barProgress = document.getElementById("barProgressTugas");
const keteranganProgress = document.getElementById("keteranganProgressTugas");

if (teksProgress) {
    teksProgress.textContent = persentase + "%";
}

if (barProgress) {
    barProgress.style.width = persentase + "%";
}

if (keteranganProgress) {
    keteranganProgress.textContent =
        `${jumlahSelesai} dari ${totalTugas} tugas telah diselesaikan.`;
}
}
    const kataKunci = pencarian
        ? pencarian.value.toLowerCase().trim()
        : "";
const status = filter ? filter.value : "semua";
    const prioritas = filterPrioritas ? filterPrioritas.value : "semua";
const mataKuliah = filterMataKuliah ? filterMataKuliah.value : "semua";
const urutan = pengurutan ? pengurutan.value : "terbaru";

    let hasil = tugas.filter(item => {
        const cocokNama =
            item.nama.toLowerCase().includes(kataKunci);

        const cocokMataKuliah =
            (item.mataKuliah || "").toLowerCase().includes(kataKunci);

        const cocokStatus =
    status === "semua" ||
    (status === "aktif" && !item.selesai) ||
    (status === "selesai" && item.selesai);
    const cocokFilterMataKuliah =
    mataKuliah === "semua" ||
    (item.mataKuliah || "").toLowerCase() === mataKuliah.toLowerCase();

const cocokPrioritas =
    prioritas === "semua" ||
    (item.prioritas || "Sedang") === prioritas;
    

return (cocokNama || cocokMataKuliah) &&
       cocokStatus &&
       cocokPrioritas &&
       cocokFilterMataKuliah;
});

    hasil.sort((a, b) => {
        if (urutan === "terbaru") {
            return (a.deadline || "9999-12-31").localeCompare(
                b.deadline || "9999-12-31"
            );
        }

        if (urutan === "terjauh") {
            return (b.deadline || "").localeCompare(
                a.deadline || ""
            );
        }

        if (urutan === "nama") {
            return a.nama.localeCompare(b.nama);
        }

        return 0;
    });

    daftar.innerHTML = hasil.length
        ? hasil.map(item => {
    const index = tugas.indexOf(item);

    const hariIni = new Date();
    hariIni.setHours(0, 0, 0, 0);

    const tanggalDeadline = item.deadline
        ? new Date(item.deadline + "T00:00:00")
        : null;

    let statusDeadline = "Belum ditentukan";
    let kelasDeadline = "deadline-aman";

    if (item.selesai) {
        statusDeadline = "Selesai";
        kelasDeadline = "deadline-selesai";
    } else if (tanggalDeadline) {
        const selisih = Math.ceil(
            (tanggalDeadline - hariIni) / 86400000
        );

        if (selisih < 0) {
            statusDeadline = "Terlambat";
            kelasDeadline = "deadline-terlambat";
        } else if (selisih <= 2) {
            statusDeadline = "Segera";
            kelasDeadline = "deadline-segera";
        }
    }

    return `
                <div class="task-card ${item.selesai ? "task-completed" : ""}">
                    <div class="task-card-header">
                        <div>
                            <h3>${item.nama}</h3>
                            <p class="task-course">${item.mataKuliah || "-"}</p>
                            <p class="task-description">${item.deskripsi || "Belum ada deskripsi."}</p>
                        </div>
                        <span class="task-priority priority-${(item.prioritas || "Sedang").toLowerCase()}">
    ${item.prioritas || "Sedang"}
</span>
                    </div>

                    <div class="task-details">
    <p class="task-deadline">
        <strong>Deadline:</strong> ${item.deadline || "Belum ditentukan"}
    </p>
    <p class="deadline-status ${kelasDeadline}">
    ${statusDeadline}
</p>

    <p><strong>Status:</strong> ${item.selesai ? "Selesai" : "Belum Selesai"}</p>
</div>

                    <div class="task-actions">
                        <button onclick="ubahStatusTugas(${index})">
                            ${item.selesai ? "Batalkan Selesai" : "Tandai Selesai"}
                        </button>
                        <button onclick="editTugas(${index})">Edit</button>
                        <button onclick="hapusTugas(${index})">Hapus</button>
                    </div>
                </div>
            `;
        }).join("")
        : "<li>Tugas tidak ditemukan.</li>";

}


async function tambahTugas() {
    const nama = document.getElementById("tugasInput");
    const mataKuliah = document.getElementById("mataKuliahTugas");
    const deskripsi = document.getElementById("deskripsiTugas");
    const deadline = document.getElementById("deadlineTugas");
    const prioritas = document.getElementById("prioritasTugas");

    if (!nama.value.trim() || !mataKuliah.value.trim() || !deadline.value || !prioritas.value) {
        alert("Lengkapi semua data tugas terlebih dahulu.");
        return;
    }

    const { data: { user }, error: userError } =
        await supabaseClient.auth.getUser();

    if (userError || !user) {
        alert("Sesi login tidak ditemukan.");
        return;
    }

    const dataTugas = {
        user_id: user.id,
        nama: nama.value.trim(),
        mata_kuliah: mataKuliah.value.trim(),
        deskripsi: deskripsi.value.trim(),
        deadline: deadline.value,
        prioritas: prioritas.value,
selesai: editTugasIndex !== null
    ? tugas[editTugasIndex].selesai
    : false
    };

    try {
        if (editTugasIndex !== null) {
            const idTugas = tugas[editTugasIndex].id;

            const { error } = await supabaseClient
                .from("tasks")
                .update(dataTugas)
                .eq("id", idTugas)
                .eq("user_id", user.id);

            if (error) throw error;

            catatAktivitas(`Mengubah tugas "${dataTugas.nama}"`);
            editTugasIndex = null;

        } else {
            const { error } = await supabaseClient
                .from("tasks")
                .insert(dataTugas);

            if (error) throw error;

            catatAktivitas(`Menambahkan tugas "${dataTugas.nama}"`);
        }

        await muatDataSupabase();

        nama.value = "";
        mataKuliah.value = "";
        deskripsi.value = "";
        deadline.value = "";
        prioritas.value = "";

        tampilkanTugas();
updateDashboard();
tampilkanKalender();
window.perbaruiKalenderMiniDashboard?.();

    } catch (error) {
        console.error("Gagal menyimpan tugas:", error);
        alert("Gagal menyimpan tugas: " + error.message);
    }
}


async function ubahStatusTugas(index) {
    const item = tugas[index];

    if (!item || !item.id) {
        alert("ID tugas tidak ditemukan.");
        return;
    }

    const { data: { user }, error: userError } =
        await supabaseClient.auth.getUser();

    if (userError || !user) {
        alert("Sesi login tidak ditemukan.");
        return;
    }

    const statusBaru = !item.selesai;

    const { error } = await supabaseClient
        .from("tasks")
        .update({ selesai: statusBaru })
        .eq("id", item.id)
        .eq("user_id", user.id);

    if (error) {
        alert("Gagal mengubah status: " + error.message);
        return;
    }

    catatAktivitas(
        statusBaru
            ? `Menyelesaikan tugas "${item.nama}"`
            : `Membatalkan penyelesaian tugas "${item.nama}"`
    );

        await muatDataSupabase();
tampilkanTugas();
updateDashboard();
tampilkanKalender();
window.perbaruiKalenderMiniDashboard?.();
}


// =====================================
// HAPUS TUGAS
// =====================================

async function hapusTugas(index) {
    const item = tugas[index];

    if (!item || !item.id) {
        alert("ID tugas tidak ditemukan.");
        return;
    }

    if (!confirm(`Apakah kamu yakin ingin menghapus tugas "${item.nama}"?`)) {
        return;
    }

    const { data: { user }, error: userError } =
        await supabaseClient.auth.getUser();

    if (userError || !user) {
        alert("Sesi login tidak ditemukan.");
        return;
    }

    const { error } = await supabaseClient
        .from("tasks")
        .delete()
        .eq("id", item.id)
        .eq("user_id", user.id);

    if (error) {
        alert("Gagal menghapus tugas: " + error.message);
        return;
    }

    catatAktivitas(`Menghapus tugas "${item.nama}"`);

await muatDataSupabase();

tampilkanTugas();
updateDashboard();
tampilkanKalender();
window.perbaruiKalenderMiniDashboard?.();
}



function editTugas(index) {
    const item = tugas[index];

    document.getElementById("tugasInput").value = item.nama;
    document.getElementById("mataKuliahTugas").value = item.mataKuliah;
    document.getElementById("deskripsiTugas").value = item.deskripsi || "";
    document.getElementById("deadlineTugas").value = item.deadline;
    document.getElementById("prioritasTugas").value = item.prioritas;

    editTugasIndex = index;

    document.getElementById("tugasInput").scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}


// =====================================
// CATATAN AKADEMIK
// =====================================
function tampilkanCatatan() {
    const daftar = document.getElementById("daftarCatatan");
    if (!daftar) return;

    if (rolePenggunaMAT !== "mahasiswa") {
        daftar.innerHTML = `
            <div class="agenda-empty">
                <div class="agenda-empty-icon">📒</div>
                <strong>Catatan Akademik</strong>
                <p>
                    ${rolePenggunaMAT === "dosen"
                        ? "Catatan aktivitas mengajar dosen belum tersedia."
                        : "Admin dapat memantau catatan akademik melalui pusat pemantauan."}
                </p>
            </div>
        `;
        return;
    }

    daftar.innerHTML = catatan.map((item, index) => `
        <li>
            ${item.isi}
            <button onclick="hapusCatatan(${index})">Hapus</button>
        </li>
    `).join("");
}


async function tambahCatatan() {
    const input = document.getElementById("catatanInput");

    if (!input || !input.value.trim()) {
        alert("Tuliskan catatan terlebih dahulu.");
        return;
    }

    const isiCatatan = input.value.trim();

    const { data: { user }, error: userError } =
        await supabaseClient.auth.getUser();

    if (userError || !user) {
        alert("Sesi login tidak ditemukan.");
        return;
    }

    const { error } = await supabaseClient
        .from("notes")
        .insert([{
            user_id: user.id,
            isi: isiCatatan
        }]);

    if (error) {
        alert("Gagal menyimpan catatan: " + error.message);
        return;
    }

    catatAktivitas(`Menambahkan catatan: ${isiCatatan}`);

    input.value = "";

    await muatDataSupabase();
    tampilkanCatatan();
    updateDashboard();
}


async function hapusCatatan(index) {
    const item = catatan[index];

    if (!item || !item.id) {
        alert("ID catatan tidak ditemukan.");
        return;
    }

    const konfirmasi = confirm(
        "Apakah kamu yakin ingin menghapus catatan ini?"
    );

    if (!konfirmasi) return;

    const { data: { user }, error: userError } =
        await supabaseClient.auth.getUser();

    if (userError || !user) {
        alert("Sesi login tidak ditemukan.");
        return;
    }

    const { error } = await supabaseClient
        .from("notes")
        .delete()
        .eq("id", item.id)
        .eq("user_id", user.id);

    if (error) {
        alert("Gagal menghapus catatan: " + error.message);
        return;
    }

    catatAktivitas(`Menghapus catatan: ${item.isi}`);

    await muatDataSupabase();
    tampilkanCatatan();
    updateDashboard();
}


// =====================================
// AKTIVITAS TERAKHIR - PER AKUN
// =====================================

async function catatAktivitas(pesan) {
    const { data: { user }, error } =
        await supabaseClient.auth.getUser();

    if (error || !user) return;

    const kunciAktivitas = `aktivitas_${user.id}`;

    let aktivitas = JSON.parse(
        localStorage.getItem(kunciAktivitas) || "[]"
    );

    aktivitas.unshift({
        pesan,
        waktu: new Date().toLocaleString("id-ID")
    });

    aktivitas = aktivitas.slice(0, 5);

    localStorage.setItem(
        kunciAktivitas,
        JSON.stringify(aktivitas)
    );

    tampilkanAktivitas();
}

async function tampilkanAktivitas() {
    const wadah = document.getElementById("aktivitasTerakhir");
    if (!wadah) return;

    const { data: { user }, error } =
        await supabaseClient.auth.getUser();

    if (error || !user) {
        wadah.innerHTML = "<p>Belum ada aktivitas terbaru.</p>";
        return;
    }

    const kunciAktivitas = `aktivitas_${user.id}`;

    const aktivitas = JSON.parse(
        localStorage.getItem(kunciAktivitas) || "[]"
    );

    wadah.innerHTML = aktivitas.length
        ? aktivitas.map(item => `
            <div class="dashboard-task-item">
                <p>${item.pesan}</p>
                <small>${item.waktu}</small>
            </div>
        `).join("")
        : "<p>Belum ada aktivitas terbaru.</p>";
}


// =====================================
// AKTIVITAS MINGGUAN
// =====================================

function tampilkanTujuhHari() {
    const wadah = document.getElementById("stripHari");
    if (!wadah) return;

    const sekarang = new Date();
    const awalMinggu = new Date(sekarang);
    awalMinggu.setDate(sekarang.getDate() - (sekarang.getDay() + 6) % 7);

    const namaHari = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

    wadah.innerHTML = "";

    for (let i = 0; i < 7; i++) {
        const tanggal = new Date(awalMinggu);
        tanggal.setDate(awalMinggu.getDate() + i);

        const aktif = tanggal.toDateString() === sekarang.toDateString();

        wadah.innerHTML += `
            <div class="week-day ${aktif ? "active-day" : ""}">
                <span>${namaHari[i]}</span>
                <strong>${tanggal.getDate()}</strong>
                ${aktif ? "<small>Hari ini</small>" : ""}
            </div>
        `;
    }

    const tanggalHariIni = document.getElementById("tanggalHariIni");

    if (tanggalHariIni) {
        tanggalHariIni.textContent = sekarang.toLocaleDateString("id-ID", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
    }
}



 
 // =====================================
 // EDUTRACK - NAVIGASI SIDEBAR
 // =====================================

function bukaTutupMenu() {
    const menu = document.getElementById("menuDropdown");
    const ikon = document.getElementById("ikonMenu");

    const sedangTerbuka = menu.style.display === "block";

    menu.style.display = sedangTerbuka ? "none" : "block";
    ikon.textContent = sedangTerbuka ? "⌄" : "⌃";
}


function bukaHalaman(id) {
    const semuaHalaman = document.querySelectorAll(
        ".content > section"
    );

    semuaHalaman.forEach(halaman => {
        halaman.style.display = "none";
    });

    const halamanTujuan = document.getElementById(id);

    if (halamanTujuan) {
        halamanTujuan.style.display = "block";
    }

    // Sidebar MAT selalu terbuka
const menu = document.getElementById("menuDropdown");

if (menu) {
    menu.style.display = "flex";
}

    // Perbarui halaman sesuai pilihan
    if (id === "dashboard") {

    // Dashboard khusus mahasiswa
    if (rolePenggunaMAT === "mahasiswa") {
        tampilkanTujuhHari();
        updateDashboard();
    }

    // Kalender mini tetap diperbarui untuk semua role
    window.perbaruiKalenderMiniDashboard?.();
}

    if (id === "jadwal") tampilkanJadwal();
    if (id === "kalender") tampilkanKalender();
    if (id === "tugas") tampilkanTugas();
    if (id === "catatan") tampilkanCatatan();
    if (id === "profil") tampilkanProfil();

    // Halaman Tugas Perkuliahan
    if (
        id === "tugasPerkuliahan" &&
        typeof muatHalamanTugasPerkuliahan === "function"
    ) {
        muatHalamanTugasPerkuliahan();
    }

    // Tandai halaman yang sedang aktif
    document.querySelectorAll(".menu-panel").forEach(tombol => {
        tombol.classList.toggle(
            "active",
            tombol.dataset.page === id
        );
    });
}

// =====================================
// PEMUATAN APLIKASI
// =====================================

document.addEventListener("DOMContentLoaded", async () => {

    const kolomCariTugas = document.getElementById("cariTugas");
    if (kolomCariTugas) {
        kolomCariTugas.addEventListener("input", tampilkanTugas);
    }

    const filterStatusTugas = document.getElementById("filterStatusTugas");
    if (filterStatusTugas) {
        filterStatusTugas.addEventListener("change", tampilkanTugas);
    }

    const filterPrioritasTugas = document.getElementById("filterPrioritasTugas");
    if (filterPrioritasTugas) {
        filterPrioritasTugas.addEventListener("change", tampilkanTugas);
    }
    const filterMataKuliah = document.getElementById("filterMataKuliah");

if (filterMataKuliah) {
    filterMataKuliah.addEventListener("change", tampilkanTugas);
}

    const urutkanTugas = document.getElementById("urutkanTugas");
    if (urutkanTugas) {
        urutkanTugas.addEventListener("change", tampilkanTugas);
    }
    

function perbaruiPilihanIdentitas(jenisId, tipeId, inputId) {
    const jenis = document.getElementById(jenisId);
    const tipe = document.getElementById(tipeId);
    const input = document.getElementById(inputId);
    const wadahTipe = document.getElementById("wadahTipeIdentitas");
    const labelIdentitas = document.getElementById("labelNomorIdentitas");

    if (!jenis || !tipe || !input) return;

    // ADMIN MAT
    if (jenis.value === "admin") {
        if (wadahTipe) {
            wadahTipe.style.display = "none";
            tipe.required = false;
            tipe.disabled = true;
        }

        if (labelIdentitas) {
            labelIdentitas.textContent = "Email Admin MAT";
        }

        input.type = "email";
        input.placeholder = "Masukkan email Admin MAT";
        input.required = true;
        input.disabled = false;
        input.value = "";
        return;
    }

    // MAHASISWA DAN DOSEN
    if (wadahTipe) {
        wadahTipe.style.display = "block";
        tipe.required = true;
        tipe.disabled = false;
    }

    if (labelIdentitas) {
        labelIdentitas.textContent = "Nomor Identitas";
    }

    input.type = "text";
    input.required = true;
    input.disabled = false;

    const pilihan = jenis.value === "dosen"
        ? [
            ["nip", "NIP"],
            ["nidn", "NIDN"],
            ["nidk", "NIDK"],
            ["nup", "NUP"]
        ]
        : [
            ["nim", "NIM"]
        ];

    tipe.innerHTML = pilihan.map(([value, label]) =>
        `<option value="${value}">${label}</option>`
    ).join("");

    input.placeholder = jenis.value === "dosen"
        ? "Masukkan nomor identitas dosen"
        : "Masukkan NIM";

    input.value = "";
}

// Atur pilihan awal
perbaruiPilihanIdentitas(
    "loginJenis",
    "loginTipeIdentitas",
    "loginIdentitas"
);

// Perbarui saat jenis pengguna berubah
document.getElementById("loginJenis")?.addEventListener("change", function () {
    perbaruiPilihanIdentitas(
        "loginJenis",
        "loginTipeIdentitas",
        "loginIdentitas"
    );
});

// =====================================
// PINDAH FORM LOGIN DAN PENDAFTARAN
// =====================================

const tombolKeDaftar = document.getElementById("tombolKeDaftar");
const tombolKeLogin = document.getElementById("tombolKeLogin");

const formLogin = document.getElementById("formLogin");
const formDaftar = document.getElementById("formDaftar");

tombolKeDaftar?.addEventListener("click", function () {
    formLogin.style.display = "none";
    formDaftar.style.display = "block";
});

tombolKeLogin?.addEventListener("click", function () {
    formDaftar.style.display = "none";
    formLogin.style.display = "block";
});

// =====================================
// LOGOUT AKUN MAT
// =====================================

async function logoutMAT() {
    const konfirmasi = confirm("Apakah kamu yakin ingin keluar dari MAT?");

    if (!konfirmasi) return;

    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        alert("Gagal keluar: " + error.message);
        return;
    }

    document.getElementById("halamanAuth").style.display = "block";

    document.querySelectorAll(".content > section").forEach(halaman => {
        halaman.style.display = "none";
    });

    document.getElementById("formLogin").style.display = "block";
    document.getElementById("formDaftar").style.display = "none";

        alert("Kamu berhasil keluar dari MAT.");
}

document.getElementById("tombolLogout")?.addEventListener("click", logoutMAT);

 // =====================================
 // LOGIN AKUN MAT - SUPABASE
 // =====================================
const loginForm = document.getElementById("loginForm");

loginForm?.addEventListener("submit", async function (event) {
    event.preventDefault();

    const role = document.getElementById("loginJenis").value;
    const identitas = document.getElementById("loginIdentitas").value.trim();
    const password = document.getElementById("loginPassword").value;

    if (!identitas || !password) {
        alert("Mohon isi identitas dan kata sandi.");
        return;
    }

    if (role === "admin" && !document.getElementById("loginIdentitas").checkValidity()) {
        alert("Masukkan alamat email Admin MAT yang valid.");
        return;
    }

    const tombolMasuk = loginForm.querySelector('button[type="submit"]');
    tombolMasuk.disabled = true;
    tombolMasuk.textContent = "Memproses...";

    try {
        const { data, error } = await supabaseClient.functions.invoke(
            "quick-service",
            {
                body: {
    role: role,
    email: role === "admin" ? identitas.toLowerCase() : null,
    identity_type: role !== "admin"
        ? document.getElementById("loginTipeIdentitas").value
        : null,
    identity_number: role !== "admin" ? identitas : null,
    password: password
}
            }
        );

        if (error) throw error;
        if (data.error) throw new Error(data.error);

        const { error: sessionError } =
            await supabaseClient.auth.setSession(data.session);

        if (sessionError) throw sessionError;

        await muatRolePenggunaMAT();
await muatDataSupabase();

        tampilkanProfil();
        tampilkanJadwal();
        tampilkanTugas();
        tampilkanCatatan();
        tampilkanAktivitas();
        tampilkanTujuhHari();
        updateDashboard();

        alert("Login berhasil!");

        document.getElementById("halamanAuth").style.display = "none";
document.getElementById("headerUtama").style.display = "block";
document.getElementById("aplikasiUtama").style.display = "flex";

bukaHalaman("dashboard");

    } catch (error) {
        console.error("Login gagal:", error);

        let pesan = error.message;

        if (error.context && typeof error.context.json === "function") {
            try {
                const detail = await error.context.json();
                pesan = detail.error || detail.message || pesan;
            } catch (e) {
                console.error("Gagal membaca detail error:", e);
            }
        }

        alert("Login gagal: " + pesan);

    } finally {
        tombolMasuk.disabled = false;
        tombolMasuk.textContent = "Masuk";
    }
});

// =====================================
// PENGATUR LABEL IDENTITAS PENDAFTARAN
// =====================================

const daftarJenis = document.getElementById("daftarJenis");
const labelDaftarIdentitas = document.getElementById("labelDaftarIdentitas");
const inputDaftarIdentitas = document.getElementById("daftarIdentitas");

function ubahLabelIdentitasDaftar() {
    const jenis = daftarJenis.value;

    if (jenis === "dosen") {
        labelDaftarIdentitas.textContent = "NIP";
        inputDaftarIdentitas.placeholder = "Masukkan NIP";
    } else {
        labelDaftarIdentitas.textContent = "NIM";
        inputDaftarIdentitas.placeholder = "Masukkan NIM";
    }
}

daftarJenis?.addEventListener("change", ubahLabelIdentitasDaftar);

ubahLabelIdentitasDaftar();

// =====================================
// PENDAFTARAN AKUN MAT - SUPABASE
// =====================================

const daftarForm = document.getElementById("daftarForm");

daftarForm?.addEventListener("submit", async function (event) {
    event.preventDefault();

    const nama = document.getElementById("daftarNama").value.trim();
    const jenis = document.getElementById("daftarJenis").value;
    const identitas = document.getElementById("daftarIdentitas").value.trim();
    const email = document.getElementById("daftarEmail").value.trim();
    const password = document.getElementById("daftarPassword").value;

    if (!nama || !identitas || !email || !password) {
        alert("Mohon lengkapi seluruh data pendaftaran.");
        return;
    }

    if (password.length < 8) {
        alert("Kata sandi minimal 8 karakter.");
        return;
    }

    const tombolDaftar = daftarForm.querySelector('button[type="submit"]');
    tombolDaftar.disabled = true;
    tombolDaftar.textContent = "Memproses...";

    try {
        const { data, error } = await supabaseClient.auth.signUp({
            email: email,
            password: password,
            options: {
    emailRedirectTo: "http://192.168.1.2:5500/index.html",

    data: {
        full_name: nama,
        role: jenis,
        identity_type: jenis === "mahasiswa" ? "nim" : "nip",
        identity_number: identitas
    }
}
        });

        if (error) throw error;

        alert(
            "Pendaftaran berhasil dikirim! Silakan periksa email untuk melakukan verifikasi akun."
        );

        daftarForm.reset();

        document.getElementById("formDaftar").style.display = "none";
        document.getElementById("formLogin").style.display = "block";

    } catch (error) {
        console.error("Pendaftaran gagal:", error);
        alert("Pendaftaran gagal: " + error.message);
    } finally {
        tombolDaftar.disabled = false;
        tombolDaftar.textContent = "Daftar Akun";
    }
});

    // Tombol Menu Utama
    document.getElementById("btnBukaMenu").addEventListener(
        "click",
        bukaTutupMenu
    );

    // Pilihan halaman sidebar
    document.querySelectorAll(".menu-panel[data-page]").forEach(tombol => {
        tombol.addEventListener("click", function() {
            bukaHalaman(this.dataset.page);
        });
    });

        // Muat pengaturan tema
muatTema();
muatUkuranTulisan();

    // =====================================
// PULIHKAN SESI LOGIN MAT
// =====================================

const { data: { session }, error } =
    await supabaseClient.auth.getSession();

const halamanAuth = document.getElementById("halamanAuth");

if (error) {
    console.error("Gagal memeriksa sesi:", error);
}
if (session) {
    halamanAuth.style.display = "none";

    document.getElementById("headerUtama").style.display = "block";
    document.getElementById("aplikasiUtama").style.display = "flex";
    try {
        await muatRolePenggunaMAT();
await muatDataSupabase();

        tampilkanProfil();
        tampilkanJadwal();
        tampilkanTugas();
        tampilkanCatatan();
        tampilkanAktivitas();
        tampilkanTujuhHari();
        updateDashboard();

        bukaHalaman("dashboard");

    } catch (error) {
        console.error("Gagal memuat data MAT:", error);
        alert("Gagal memuat data MAT: " + error.message);
    }

} else {
    halamanAuth.style.display = "";

    document.querySelectorAll(".content > section").forEach(halaman => {
        halaman.style.display = "none";
    });
    }
});

// =====================================
// PENGATURAN MENU BERDASARKAN ROLE MAT
// =====================================
function aturMenuBerdasarkanRole() {
    const menuDiizinkan = {
        mahasiswa: [
            "dashboard",
            "jadwal",
            "kalender",
            "tugas",
            "tugasPerkuliahan",
            "catatan",
            "profil"
        ],

        dosen: [
            "dashboard",
            "jadwal",
            "kalender",
            "tugasPerkuliahan",
            "catatan",
            "profil"
        ],

        admin: [
            "dashboard",
            "jadwal",
            "kalender",
            "tugas",
            "tugasPerkuliahan",
            "catatan",
            "profil"
        ]
    };

    const menuAktif = menuDiizinkan[rolePenggunaMAT] || [];

    document.querySelectorAll(".menu-panel[data-page]").forEach(menu => {
        const halaman = menu.dataset.page;

        menu.style.display = menuAktif.includes(halaman)
            ? "flex"
            : "none";
    });
}

// =====================================
// EKSPOR DATA EDUTRACK
// =====================================


async function eksporData() {
    try {
        const { data: { user }, error } =
            await supabaseClient.auth.getUser();

        if (error || !user) {
            throw new Error("Silakan login terlebih dahulu.");
        }

        await muatDataSupabase();

        const kunciAktivitas = `aktivitas_${user.id}`;

        const aktivitas = JSON.parse(
            localStorage.getItem(kunciAktivitas) || "[]"
        );

        const dataCadangan = {
            aplikasi: "MAT",
            versi: 1,
            tanggalEkspor: new Date().toISOString(),
            jadwal,
            tugas,
            catatan,
            aktivitas
        };

        const isiFile = JSON.stringify(dataCadangan, null, 4);

        const file = new Blob([isiFile], {
            type: "application/json"
        });

        const url = URL.createObjectURL(file);
        const tautan = document.createElement("a");

        tautan.href = url;
        tautan.download = "Cadangan-Data-MAT.json";

        document.body.appendChild(tautan);
        tautan.click();
        document.body.removeChild(tautan);

        URL.revokeObjectURL(url);

        alert("Data MAT berhasil diekspor.");

    } catch (error) {
        console.error("Ekspor gagal:", error);
        alert("Gagal mengekspor data: " + error.message);
    }
}



// =====================================
// IMPOR DATA MAT - SUPABASE
// =====================================

async function imporData() {
    const fileInput = document.getElementById("fileImporData");
    const file = fileInput?.files?.[0];

    if (!file) {
        alert("Silakan pilih file cadangan MAT terlebih dahulu.");
        return;
    }

    if (!confirm("Data jadwal, tugas, dan catatan akun saat ini akan diganti dengan data cadangan. Lanjutkan?")) {
        return;
    }

    try {
        const { data: { user }, error: userError } =
            await supabaseClient.auth.getUser();

        if (userError || !user) {
            throw new Error("Silakan login terlebih dahulu.");
        }

        const data = JSON.parse(await file.text());

        if (
            !data ||
            !Array.isArray(data.jadwal) ||
            !Array.isArray(data.tugas) ||
            !Array.isArray(data.catatan)
        ) {
            throw new Error("Format file cadangan tidak sesuai.");
        }

        // Siapkan data jadwal
        const dataJadwal = data.jadwal.map(item => ({
            nama: item.nama,
            hari: item.hari || "",
            mulai: item.mulai || "",
            selesai: item.selesai || "",
            dosen: item.dosen || "",
            ruang: item.ruang || ""
        }));

        // Siapkan data tugas
        const dataTugas = data.tugas.map(item => ({
            nama: item.nama,
            mata_kuliah: item.mata_kuliah || item.mataKuliah || "",
            deskripsi: item.deskripsi || "",
            deadline: item.deadline || null,
            prioritas: item.prioritas || "Sedang",
            selesai: Boolean(item.selesai)
        }));

        // Siapkan data catatan
        const dataCatatan = data.catatan.map(item => ({
            isi: item.isi
        }));

        // Pulihkan seluruh data melalui satu transaksi database
        const { error } = await supabaseClient.rpc(
            "pulihkan_data_mat",
            {
                data_jadwal: dataJadwal,
                data_tugas: dataTugas,
                data_catatan: dataCatatan
            }
        );

        if (error) throw error;

        // Pulihkan aktivitas khusus akun
        if (Array.isArray(data.aktivitas)) {
            localStorage.setItem(
                `aktivitas_${user.id}`,
                JSON.stringify(data.aktivitas.slice(0, 5))
            );
        }

        // Muat ulang data dari Supabase
        await muatDataSupabase();

        tampilkanJadwal();
tampilkanTugas();
tampilkanCatatan();
tampilkanAktivitas();
updateDashboard();
tampilkanKalender();

alert("Data MAT berhasil dipulihkan.");
        fileInput.value = "";

    } catch (error) {
        console.error("Impor data gagal:", error);
        alert("Gagal memulihkan data: " + error.message);
    }
}


// =====================================
// EDUTRACK - PENGATURAN TEMA
// =====================================

function ubahTema() {
    const tombol = document.getElementById("tombolTema");

    document.body.classList.toggle("dark-mode");

    const modeGelap = document.body.classList.contains("dark-mode");

    localStorage.setItem("temaEduTrack", modeGelap ? "gelap" : "terang");

    tombol.textContent = modeGelap
        ? "☀️ Aktifkan Mode Terang"
        : "🌙 Aktifkan Mode Gelap";
}

// Memuat tema yang tersimpan
function muatTema() {
    const temaTersimpan = localStorage.getItem("temaEduTrack");
    const tombol = document.getElementById("tombolTema");

    if (temaTersimpan === "gelap") {
        document.body.classList.add("dark-mode");
        tombol.textContent = "☀️ Aktifkan Mode Terang";
    } else {
        document.body.classList.remove("dark-mode");
        tombol.textContent = "🌙 Aktifkan Mode Gelap";
    }
}

// =====================================
// EDUTRACK - UKURAN TULISAN
// =====================================

function ubahUkuranTulisan() {
    const pilihan = document.getElementById("ukuranTulisan");

    if (!pilihan) return;

    const ukuran = pilihan.value;

    document.documentElement.style.fontSize = ukuran;

    localStorage.setItem("ukuranTulisanEduTrack", ukuran);
}

// Memuat ukuran tulisan yang tersimpan
function muatUkuranTulisan() {
    const pilihan = document.getElementById("ukuranTulisan");

    if (!pilihan) return;

    const ukuranTersimpan =
        localStorage.getItem("ukuranTulisanEduTrack") || "16px";

    pilihan.value = ukuranTersimpan;
    document.documentElement.style.fontSize = ukuranTersimpan;
}
window.pilihTanggalKalender = function(tanggal) {
    tanggalDipilihKalender = new Date(tanggal + "T00:00:00");

    const selisih = (tanggalDipilihKalender.getDay() + 6) % 7;

    tanggalAwalMinggu = new Date(tanggalDipilihKalender);
    tanggalAwalMinggu.setDate(
        tanggalAwalMinggu.getDate() - selisih
    );

    tanggalKalender = new Date(
        tanggalDipilihKalender.getFullYear(),
        tanggalDipilihKalender.getMonth(),
        1
    );

    tampilkanKalender();
};
// =====================================
// MINI CALENDAR DASHBOARD MAT
// =====================================

(function () {
    const grid = document.getElementById("dashboardMiniCalendarGrid");
    const daftarAgenda = document.getElementById("dashboardDaftarAgenda");
    const labelTanggal = document.getElementById("dashboardTanggalAgenda");
    const pilihBulan = document.getElementById("dashboardPilihBulan");

    if (!grid || !daftarAgenda || !labelTanggal || !pilihBulan) return;

    let tanggalAktif = new Date();
    tanggalAktif.setHours(0, 0, 0, 0);

    const namaHari = [
        "Minggu", "Senin", "Selasa", "Rabu",
        "Kamis", "Jumat", "Sabtu"
    ];

    const namaBulan = [
        "Januari", "Februari", "Maret", "April",
        "Mei", "Juni", "Juli", "Agustus",
        "September", "Oktober", "November", "Desember"
    ];

    function ambilJadwal() {
        return typeof jadwal !== "undefined" && Array.isArray(jadwal)
            ? jadwal : [];
    }

    function ambilTugas() {
        return typeof tugas !== "undefined" && Array.isArray(tugas)
            ? tugas : [];
    }

    function formatTanggal(date) {
        const tahun = date.getFullYear();
        const bulan = String(date.getMonth() + 1).padStart(2, "0");
        const hari = String(date.getDate()).padStart(2, "0");
        return `${tahun}-${bulan}-${hari}`;
    }

    function buatTanggalAman(nilai) {
        if (!nilai) return null;

        const teks = String(nilai).slice(0, 10);
        const bagian = teks.split("-");

        if (bagian.length !== 3) return null;

        const hasil = new Date(
            Number(bagian[0]),
            Number(bagian[1]) - 1,
            Number(bagian[2])
        );

        return isNaN(hasil.getTime()) ? null : hasil;
    }

    function tampilkanMinggu() {
        grid.innerHTML = "";

        const awalMinggu = new Date(tanggalAktif);
        awalMinggu.setDate(awalMinggu.getDate() - awalMinggu.getDay());

        for (let i = 0; i < 7; i++) {
            const tanggal = new Date(awalMinggu);
            tanggal.setDate(awalMinggu.getDate() + i);

            const tombol = document.createElement("button");
            tombol.type = "button";
            tombol.className = "mini-week-day";

            if (formatTanggal(tanggal) === formatTanggal(tanggalAktif)) {
                tombol.classList.add("active");
            }

            const hari = document.createElement("span");
            hari.textContent = namaHari[i].slice(0, 3);

            const angka = document.createElement("span");
            angka.textContent = tanggal.getDate();

            tombol.append(hari, angka);

            tombol.addEventListener("click", function () {
                tanggalAktif = new Date(tanggal);
                perbaruiKalenderMini();
            });

            grid.appendChild(tombol);
        }
    }

   
function tampilkanAgenda() {
    daftarAgenda.innerHTML = "";

    const tanggalDipilih = formatTanggal(tanggalAktif);
    const hariDipilih = namaHari[tanggalAktif.getDay()];

    labelTanggal.textContent =
        `${namaBulan[tanggalAktif.getMonth()].toUpperCase()}, ${tanggalAktif.getDate()}`;

    const agenda = [];

    // Ambil jadwal berdasarkan hari
    ambilJadwal().forEach(item => {
        const hariJadwal = String(item.hari || "").toLowerCase();

        if (hariJadwal === hariDipilih.toLowerCase()) {
            agenda.push({
                waktu: item.mulai || "",
                nama: item.nama || "Jadwal kuliah",
                jenis: "jadwal",
                pemilikNama: item.pemilikNama || "",
                pemilikRole: item.pemilikRole || ""
            });
        }
    });

    // Ambil tugas berdasarkan tanggal deadline
    ambilTugas().forEach(item => {
        const deadline = buatTanggalAman(item.deadline);

        if (
            deadline &&
            formatTanggal(deadline) === tanggalDipilih &&
            item.selesai !== true
        ) {
            const waktu = String(item.deadline).includes("T")
                ? String(item.deadline).slice(11, 16)
                : "";

            agenda.push({
                waktu,
                nama: item.nama || "Deadline tugas",
                jenis: "tugas",
                pemilikNama: item.pemilikNama || "",
                pemilikRole: item.pemilikRole || ""
            });
        }
    });

    agenda.sort((a, b) => a.waktu.localeCompare(b.waktu));

    if (agenda.length === 0) {
        const kosong = document.createElement("p");
        kosong.className = "mini-agenda-empty";
        kosong.textContent = "Belum ada agenda pada tanggal ini.";
        daftarAgenda.appendChild(kosong);
        return;
    }

    agenda.forEach(item => {
        const baris = document.createElement("div");
        baris.className = "mini-agenda-item";

        const waktu = document.createElement("span");
        waktu.className = "mini-agenda-time";
        waktu.textContent = item.waktu || "—";

        const titik = document.createElement("span");
        titik.className = "mini-agenda-dot";

        if (item.jenis === "tugas") {
            titik.style.background = "#e5a24c";
        }

        const detail = document.createElement("div");
        detail.className = "mini-agenda-detail";

        const nama = document.createElement("span");
        nama.className = "mini-agenda-name";
        nama.textContent = item.nama;

        detail.appendChild(nama);

        if (rolePenggunaMAT === "admin") {
            const pemilik = document.createElement("small");
            pemilik.className = "mini-agenda-owner";

            const role = item.pemilikRole === "mahasiswa"
                ? "Mahasiswa"
                : item.pemilikRole === "dosen"
                    ? "Dosen"
                    : "Pengguna";

            pemilik.textContent =
                `${item.pemilikNama || "Pengguna MAT"} • ${role}`;

            detail.appendChild(pemilik);
        }

        baris.append(waktu, titik, detail);
        daftarAgenda.appendChild(baris);
    });
}

    function perbaruiKalenderMini() {
        tampilkanMinggu();
        tampilkanAgenda();

        pilihBulan.value = String(tanggalAktif.getMonth());
    }

    pilihBulan.addEventListener("change", function () {
        const bulanBaru = Number(this.value);
        const tahun = tanggalAktif.getFullYear();
        const hari = tanggalAktif.getDate();

        const jumlahHari = new Date(tahun, bulanBaru + 1, 0).getDate();

        tanggalAktif = new Date(
            tahun,
            bulanBaru,
            Math.min(hari, jumlahHari)
        );

        perbaruiKalenderMini();
    });

    window.perbaruiKalenderMiniDashboard = perbaruiKalenderMini;

    perbaruiKalenderMini();
})();
window.toggleNotifikasiDeadline = function () {
    const panel = document.getElementById("panelNotifikasiDeadline");

    if (!panel) {
        console.error("Panel notifikasi tidak ditemukan.");
        return;
    }

    panel.hidden = !panel.hidden;
};
