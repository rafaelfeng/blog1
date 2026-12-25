% nexstep.cls: kelas LaTeX untuk materi ajar NexStep (modul, lembar latihan, kunci).
% Bisa dipakai dengan pdfLaTeX, LuaLaTeX, dan XeLaTeX, juga di Overleaf.
% Panduan: README.md di folder templates. Contoh: contoh-modul.tex.
%
%   \documentclass[guru]{nexstep}    petunjuk, jawaban, dan pembahasan ikut tercetak
%   \documentclass[siswa]{nexstep}   ketiganya disembunyikan (bawaan)
%   opsi lain: hemat (judul tanpa blok warna, hemat tinta), 10pt, 11pt, 12pt
\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{nexstep}[2026/12/25 v1.0 Materi ajar NexStep]

\newif\ifns@guru
\newif\ifns@hemat
\DeclareOption{guru}{\ns@gurutrue}
\DeclareOption{siswa}{\ns@gurufalse}
\DeclareOption{hemat}{\ns@hemattrue}
\DeclareOption*{\PassOptionsToClass{\CurrentOption}{article}}
\ProcessOptions\relax
\LoadClass[a4paper]{article}

% ---- huruf: teks dan rumus Latin Modern, judul sans serif
\RequirePackage{iftex}
\ifPDFTeX
  \RequirePackage[utf8]{inputenc}
  \RequirePackage[T1]{fontenc}
  \RequirePackage{lmodern}
  \RequirePackage[scaled=.92]{helvet}
\else
  \RequirePackage{fontspec}
  % Plus Jakarta Sans (huruf situs) dipakai kalau terpasang di komputer
  \IfFontExistsTF{Plus Jakarta Sans}%
    {\setsansfont{Plus Jakarta Sans}[Scale=.92]}%
    {\setsansfont{texgyreheros}[Scale=.92,Extension=.otf,UprightFont=*-regular,
      BoldFont=*-bold,ItalicFont=*-italic,BoldItalicFont=*-bolditalic]}
\fi
\RequirePackage{microtype}
\RequirePackage{amsmath,amssymb,mathtools}
\RequirePackage[a4paper,margin=2.2cm,top=2.5cm,bottom=2.3cm,headheight=16pt]{geometry}
\RequirePackage{graphicx,enumitem,titlesec,fancyhdr,multicol,needspace}
\RequirePackage{tikz}
\usetikzlibrary{calc,angles,quotes,arrows.meta,positioning,intersections,patterns}
\RequirePackage[most]{tcolorbox}
\RequirePackage[hidelinks]{hyperref}

% ---- warna, sama dengan situs
\definecolor{nsbiru}{HTML}{2340D6}
\definecolor{nsbirutua}{HTML}{162C9E}
\definecolor{nsbirumuda}{HTML}{E9EEFD}
\definecolor{nskuning}{HTML}{FFCF33}
\definecolor{nskuningmuda}{HTML}{FFF3C4}
\definecolor{nspapan}{HTML}{101B52}
\definecolor{nstinta}{HTML}{121A3E}
\definecolor{nsredup}{HTML}{59638A}
\definecolor{nsgaris}{HTML}{D9E1F7}
\definecolor{nsabu}{HTML}{F0F1F5}
\definecolor{nshijau}{HTML}{1F7A4D}
\definecolor{nshijaumuda}{HTML}{E6F4EC}
\tikzset{nsgambar/.style={line width=.8pt,line cap=round,line join=round,color=nstinta},
  nsisi/.style={fill=nsbirumuda}, nssorot/.style={color=nsbiru,line width=1.2pt},
  nstitik/.style={circle,fill=nsbiru,inner sep=1.6pt}}

\newcommand*\nslogo[1][1.6em]{\IfFileExists{nexstep-logo.pdf}%
  {\raisebox{-.28\height}{\includegraphics[height=#1]{nexstep-logo.pdf}}}{}}
% nama dengan x miring dari rumus; #1 = warna x
\newcommand*\nexstep[1][nsbiru]{\texorpdfstring
  {{\sffamily\bfseries Ne\textcolor{#1}{\normalfont\boldmath$x$}Step}}{NexStep}}

% ---- keterangan di blok judul
\def\ns@judul{Judul materi}\def\ns@sub{}\def\ns@kelas{}\def\ns@pengajar{}\def\ns@temu{}\def\ns@tgl{}
\newcommand*\judul[1]{\def\ns@judul{#1}}
\newcommand*\subjudul[1]{\def\ns@sub{#1}}
\newcommand*\kelas[1]{\def\ns@kelas{#1}}
\newcommand*\pengajar[1]{\def\ns@pengajar{#1}}
\newcommand*\pertemuan[1]{\def\ns@temu{#1}}
\newcommand*\tanggal[1]{\def\ns@tgl{#1}}
\def\ns@pisah{}
\newcommand*\ns@butir[1]{\ifx#1\@empty\else\ns@pisah#1\def\ns@pisah{\quad\textperiodcentered\quad}\fi}
\newcommand*\ns@rincian{{\def\ns@pisah{}\ns@butir\ns@kelas\ns@butir\ns@temu\ns@butir\ns@pengajar\ns@butir\ns@tgl}}
\ifns@guru\def\ns@edisi{Edisi pengajar}\else\def\ns@edisi{Edisi siswa}\fi

\ifns@hemat
  \tcbset{nsjudul/.style={colback=white,colframe=nstinta,boxrule=.8pt}}
  \colorlet{ns@huruf}{nstinta}\colorlet{ns@aksen}{nsbiru}\colorlet{ns@samar}{nsredup}
\else
  \tcbset{nsjudul/.style={colback=nspapan,colframe=nspapan,boxrule=0pt,
    underlay={\begin{tcbclipinterior}
      \draw[step=5mm,white,opacity=.09,line width=.4pt,shift={(interior.south east)}] (-20,0) grid (0,12);
      % anak tangga: setiap langkah berdiri di atas langkah sebelumnya
      \begin{scope}[shift={(interior.south east)}]
        \foreach \i/\c in {1/.10,2/.16,3/.24,4/.34}
          \fill[white,opacity=\c] ({-3+.5*\i},0) rectangle ++(.5,{.5*\i});
        \fill[nskuning] (-.5,0) rectangle ++(.5,2.5);
      \end{scope}\end{tcbclipinterior}}}}
  \colorlet{ns@huruf}{white}\colorlet{ns@aksen}{nskuning}\colorlet{ns@samar}{white!78!nspapan}
\fi
\newcommand*\buatjudul{%
  \thispagestyle{nsawal}%
  \begin{tcolorbox}[enhanced,nsjudul,arc=3mm,left=7mm,right=34mm,top=6mm,bottom=6mm,after skip=7mm]
    \sffamily\color{ns@huruf}\raggedright
    {\nslogo[1.7em]\hspace{.55em}\large\nexstep[ns@aksen]\par}\vspace{6mm}
    {\fontsize{23}{27}\selectfont\bfseries\ns@judul\par}
    \ifx\ns@sub\@empty\else\vspace{1.5mm}{\large\ns@sub\par}\fi
    \vspace{4mm}{\small\color{ns@samar}\ns@rincian\par}
  \end{tcolorbox}\noindent\ignorespacesafterend}

% ---- kepala dan kaki halaman
\pagestyle{fancy}\fancyhf{}
\renewcommand\headrulewidth{0pt}
\newcommand*\ns@kaki{\fancyfoot[L]{\footnotesize\sffamily\color{nsredup}\ns@edisi}%
  \fancyfoot[R]{\footnotesize\sffamily\color{nstinta}\bfseries\thepage}}
\fancyhead[L]{\footnotesize\nslogo[1.35em]\hspace{.5em}\nexstep}
\fancyhead[R]{\footnotesize\sffamily\color{nsredup}\ns@judul}
\ns@kaki
\fancypagestyle{nsawal}{\fancyhf{}\ns@kaki}

% ---- judul bagian
\titleformat{\section}{\Large\sffamily\bfseries\color{nstinta}}{\textcolor{nsbiru}{\thesection}}{.6em}{}
\titleformat{\subsection}{\large\sffamily\bfseries\color{nstinta}}{\textcolor{nsbiru}{\thesubsection}}{.6em}{}
\titlespacing*{\section}{0pt}{3.2ex plus 1ex}{1.2ex}
\titlespacing*{\subsection}{0pt}{2.4ex plus .8ex}{.8ex}
\setlength\parindent{0pt}\setlength\parskip{.55em plus .1em}
\setlist{itemsep=.2em,topsep=.3em}
\setlist[itemize,1]{label=\textcolor{nsbiru}{\textbullet}}

% ---- kotak bernomor: definisi, teorema, lema, akibat, contoh; judul boleh kosong
\newcounter{nskotak}[section]
\renewcommand\thenskotak{\ifnum\value{section}>0 \thesection.\fi\arabic{nskotak}}
\tcbset{nskotak/.style={enhanced,breakable,boxrule=0pt,arc=2mm,
  left=4.5mm,right=4.5mm,top=3mm,bottom=3.2mm,before skip=3.5mm,after skip=3.5mm,
  before upper={\setlength\parskip{.45em}}}}
\newcommand*\ns@label[3]{{\sffamily\bfseries\small\color{#1}#2}%
  \if\relax\detokenize{#3}\relax\else{\sffamily\small\color{nstinta}\enspace#3}\fi\par\nopagebreak}
% #1 nama lingkungan, #2 kata, #3 warna dasar, #4 warna kata
\newcommand*\ns@buat[4]{%
  \newenvironment{#1}[1][]%
    {\refstepcounter{nskotak}\begin{tcolorbox}[nskotak,colback=#3,colframe=#3]\ns@label{#4}{#2 \thenskotak}{##1}\ignorespaces}%
    {\end{tcolorbox}}}
\ns@buat{definisi}{Definisi}{nsbirumuda}{nsbirutua}
\ns@buat{teorema}{Teorema}{nskuningmuda}{nstinta}
\ns@buat{lema}{Lema}{nskuningmuda}{nstinta}
\ns@buat{akibat}{Akibat}{nskuningmuda}{nstinta}
\newenvironment{contoh}[1][]%
  {\refstepcounter{nskotak}\begin{tcolorbox}[nskotak,colback=white,colframe=nsbiru!45,boxrule=.7pt]%
   \ns@label{nsbiru}{Contoh \thenskotak}{#1}\ignorespaces}{\end{tcolorbox}}
\newenvironment{tujuan}%
  {\begin{tcolorbox}[nskotak,colback=nsbirumuda,colframe=nsbirumuda]\ns@label{nsbirutua}{Setelah materi ini kamu bisa}{}\ignorespaces}%
  {\end{tcolorbox}}
\newenvironment{strategi}[1][]%
  {\begin{tcolorbox}[nskotak,colback=nshijaumuda,colframe=nshijaumuda]\ns@label{nshijau}{Strategi}{#1}\ignorespaces}{\end{tcolorbox}}
\newenvironment{catatan}[1][]%
  {\begin{tcolorbox}[nskotak,colback=nsabu,colframe=nsabu]\ns@label{nsredup!80!black}{Catatan}{#1}\ignorespaces}{\end{tcolorbox}}

% ---- bukti, dan bukti per langkah dengan alasan
\newcommand*\ns@kotakakhir{\textcolor{nsbiru}{\rule{.55em}{.55em}}}
\newcommand*\selesai{\unskip\nobreak\hfill\penalty50\hskip1em\null\nobreak\hfill\ns@kotakakhir
  {\parfillskip=0pt\finalhyphendemerits=0\par}}
\newenvironment{bukti}[1][Bukti]{\par{\sffamily\bfseries\small\color{nsbirutua}#1.}\enspace\ignorespaces}{\selesai}
\newenvironment{solusi}{\begin{bukti}[Penyelesaian]}{\end{bukti}}
\newcounter{nslangkah}
\newenvironment{langkahbukti}[1][Bukti]%
  {\par\setcounter{nslangkah}{0}{\sffamily\bfseries\small\color{nsbirutua}#1}\hfill
   \makebox[.33\linewidth][l]{\sffamily\footnotesize\color{nsredup}Alasan}\par\nopagebreak}%
  {\par\nopagebreak\vspace{-.4em}\hspace*{\fill}\ns@kotakakhir\par}
\newcommand\langkah[2]{\par\stepcounter{nslangkah}\noindent
  \begin{minipage}[t]{.07\linewidth}%
    \tikz[baseline=(n.base)]\node[circle,fill=nsbiru,text=white,inner sep=0pt,minimum size=1.55em,
      font=\sffamily\bfseries\footnotesize](n){\thenslangkah};\end{minipage}%
  \begin{minipage}[t]{.56\linewidth}\setlength\parskip{.35em}#1\end{minipage}\hfill
  \begin{minipage}[t]{.33\linewidth}\raggedright\small\leavevmode\color{nsredup}#2\end{minipage}\par\vspace{.45em}}

% ---- soal. Nama perintahnya sama dengan "Impor dari TeX" di situs, jadi berkas ini bisa langsung
% dimasukkan ke kuis dan kontes: soal, \choices, \petunjuk, \kunci, \sol
\newcounter{soal}
\newenvironment{soal}[1][]%
  {\par\needspace{4\baselineskip}\addvspace{1em}%
   \if\relax\detokenize{#1}\relax\else\setcounter{soal}{\numexpr#1-1\relax}\fi\refstepcounter{soal}%
   \begin{list}{\sffamily\bfseries\textcolor{nsbiru}{\thesoal.}}{\leftmargin2.1em\labelwidth1.6em\labelsep.5em
     \topsep0pt\partopsep0pt\parsep.45em\listparindent0pt\rightmargin0pt}\item\ignorespaces}%
  {\end{list}}
\newcommand\ns@bantu[4]{\par{\setlength\fboxsep{0pt}\begin{tcolorbox}[nskotak,colback=#2,colframe=#2,left=3mm,right=3mm,
  top=1.8mm,bottom=2mm,before skip=2mm,after skip=1mm]\small{\sffamily\bfseries\color{#3}#1}\enspace#4\end{tcolorbox}}}
\ifns@guru
  \newcommand\petunjuk[1]{\ns@bantu{Petunjuk}{nskuningmuda}{nstinta}{#1}}
  \newcommand\kunci[1]{\ns@bantu{Jawaban}{nshijaumuda}{nshijau}{#1}}
  \newcommand\sol[1]{\ns@bantu{Pembahasan}{nsbirumuda}{nsbirutua}{#1}}
  \newcommand\ruang[1]{}
  \newcommand\khususguru[1]{#1}
\else
  \newcommand\petunjuk[1]{\ignorespaces}
  \newcommand\kunci[1]{\ignorespaces}
  \newcommand\sol[1]{\ignorespaces}
  \newcommand\ruang[1]{\par\vspace{#1}}  % tempat menjawab, hanya di edisi siswa
  \newcommand\khususguru[1]{\ignorespaces}
\fi

% \choices{..}{..}{..}: dua sampai delapan pilihan. Sebaris kalau muat, kalau tidak dua kolom atau satu
\newcounter{nspilih}\newlength\ns@lebar\newlength\ns@maks
\newcommand\choices{\par\setcounter{nspilih}{0}\setlength\ns@maks{0pt}\def\ns@daftar{}\ns@ambil}
\newcommand\ns@ambil{\@ifnextchar\bgroup\ns@satu\ns@susun}
\newcommand\ns@satu[1]{\stepcounter{nspilih}\settowidth\ns@lebar{#1}%
  \ifdim\ns@lebar>\ns@maks\setlength\ns@maks\ns@lebar\fi
  \g@addto@macro\ns@daftar{\ns@pilihan{#1}}\ns@ambil}
\newcommand\ns@susun{\addtolength\ns@maks{2.6em}%
  \ifdim\value{nspilih}\ns@maks<\linewidth\setlength\ns@lebar{\dimexpr\linewidth/\value{nspilih}-1pt\relax}%
  \else\ifdim2\ns@maks<\linewidth\setlength\ns@lebar{.5\linewidth}\else\setlength\ns@lebar\linewidth\fi\fi
  \setcounter{nspilih}{0}{\raggedright\ns@daftar\par}}
\newcommand\ns@pilihan[1]{\stepcounter{nspilih}\parbox[t]{\ns@lebar}{%
  \makebox[1.7em][l]{\sffamily\bfseries\small\color{nsbiru}\Alph{nspilih}}%
  \parbox[t]{\dimexpr\ns@lebar-2.2em\relax}{\raggedright#1\strut}}\hspace{0pt}}

% ---- singkatan yang sering dipakai
\newcommand\N{\mathbb N}\newcommand\Z{\mathbb Z}\newcommand\Q{\mathbb Q}\newcommand\R{\mathbb R}
\DeclarePairedDelimiter\abs{\lvert}{\rvert}
\DeclarePairedDelimiter\floor{\lfloor}{\rfloor}
\DeclarePairedDelimiter\ceil{\lceil}{\rceil}
\DeclareMathOperator\fpb{FPB}
\DeclareMathOperator\kpk{KPK}
\AtBeginDocument{\hypersetup{pdftitle={\ns@judul},pdfauthor={\ns@pengajar}}}
\endinput
