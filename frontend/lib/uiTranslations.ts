export type UiLanguageCode = 'en' | 'te' | 'hi';

export const ONBOARDING_STORAGE_KEY = 'mediscan_onboarding_done';

export interface UiStrings {
  nav: {
    brand: string;
    overview: string;
    pipeline: string;
    analyzer: string;
    safeguards: string;
    timeline: string;
    history: string;
    guide: string;
    languageLabel: string;
    menuOpen: string;
    menuClose: string;
    backToAnalyzer: string;
    openSavedReports: string;
    openTimeline: string;
    openGuide: string;
  };
  hero: {
    badge: string;
    title: string;
    subtitle: string;
    ctaUpload: string;
    ctaSample: string;
  };
  upload: {
    eyebrow: string;
    title: string;
    subtitle: string;
    dropTitle: string;
    dropHint: string;
    tabFile: string;
    tabText: string;
    pastePlaceholder: string;
    sampleCbc: string;
    sampleDiabetes: string;
    sampleNonMedical: string;
    runAnalysis: string;
    analyzing: string;
    fileLimitNote: string;
    removeFile: string;
    readyBadge: string;
    selectedFileLabel: string;
    changeFile: string;
    errorEmpty: string;
    supportedFormats: string;
  };
  dashboard: {
    eyebrow: string;
    primaryFocus: string;
    riskScore: string;
    riskLow: string;
    riskMedium: string;
    riskHigh: string;
    statusLow: string;
    statusNormal: string;
    statusHigh: string;
    statusCritical: string;
    outOfRangeSummary: string;
    biomarkersTitle: string;
    clinicalExplanation: string;
    guidanceTitle: string;
    doctorQuestionsTitle: string;
    listenSummary: string;
    listenAlert: string;
    stopAudio: string;
    speaking: string;
    synthesizing: string;
    exportFhir: string;
    validFhirBadge: string;
    shareLink: string;
    creatingShare: string;
    shareCopied: string;
    shareExpires: string;
    shareRevoke: string;
    shareRefreshViews: string;
    shareViews: string;
    doctorPdf: string;
    viewTrends: string;
    copyQuestions: string;
    copied: string;
    downloadSummary: string;
    printReport: string;
    disclaimer: string;
    alertBannerTitle: string;
  };
  timeline: {
    eyebrow: string;
    title: string;
    subtitle: string;
    loadDemo: string;
    demoLoaded: string;
    emptyTitle: string;
    emptyState: string;
    significantChanges: string;
    historicalShifts: string;
    boundCrossed: string;
    gt20Change: string;
    doctorSummaryPdf: string;
    pdfDownloaded: string;
    selectBiomarker: string;
    trackedCount: string;
    reportsCount: string;
    allPatients: string;
    backToAnalyzer: string;
    openReport: string;
    latestLabel: string;
    refLabel: string;
    vsPrevious: string;
    noSignificantChanges: string;
    patientFilterLabel: string;
    rawConverted: string;
    dateRangeEmpty: string;
  };
  history: {
    title: string;
    subtitle: string;
    emptyTitle: string;
    emptyState: string;
    exportJson: string;
    exportedNotice: string;
    clearAll: string;
    clearConfirmTitle: string;
    clearConfirmDesc: string;
    confirmDelete: string;
    confirmClear: string;
    cancel: string;
    deleteReport: string;
    close: string;
    newestFirst: string;
    activeBadge: string;
    markersCount: string;
    openReport: string;
    clearedNotice: string;
    deletedNotice: string;
  };
  chat: {
    title: string;
    subtitle: string;
    placeholder: string;
    send: string;
    stop: string;
    voiceMode: string;
    voiceModeOn: string;
    voiceModeOff: string;
    micStart: string;
    micStop: string;
    clearChat: string;
    openChat: string;
    closeChat: string;
    thinking: string;
    emptyPrompt: string;
    speakReply: string;
    disclaimer: string;
  };
  onboarding: {
    dialogLabel: string;
    stepLabel: string;
    ofLabel: string;
    step1Title: string;
    step1Desc: string;
    step2Title: string;
    step2Desc: string;
    step3Title: string;
    step3Desc: string;
    step4Title: string;
    step4Desc: string;
    step5Title: string;
    step5Desc: string;
    next: string;
    back: string;
    skip: string;
    finish: string;
    replay: string;
    close: string;
  };
  footer: {
    tagline: string;
    disclaimer: string;
    navHeading: string;
    links: string;
    builtBy: string;
  };
  doctors: {
    eyebrow: string;
    title: string;
    subtitle: string;
    matchedFor: string;
    generalFallback: string;
    allCities: string;
    filterCity: string;
    tapForAddress: string;
    hospitalAddress: string;
    cityLabel: string;
    phoneLabel: string;
    timingsLabel: string;
    feesLabel: string;
    copyAddress: string;
    copied: string;
    openMaps: string;
    close: string;
    noDoctorsInCity: string;
    showAllCities: string;
    disclaimer: string;
    callHospital: string;
    matchReason: string;
  };
}

export const UI_TRANSLATIONS: Record<UiLanguageCode, UiStrings> = {
  en: {
    nav: {
      brand: 'MediScan AI',
      overview: 'Overview',
      pipeline: 'Pipeline',
      analyzer: 'Analyzer',
      safeguards: 'Safeguards',
      timeline: 'Timeline',
      history: 'History',
      guide: 'Guide',
      languageLabel: 'Language',
      menuOpen: 'Open navigation menu',
      menuClose: 'Close navigation menu',
      backToAnalyzer: 'Back to Analyzer',
      openSavedReports: 'Open saved reports history',
      openTimeline: 'Open longitudinal report timeline',
      openGuide: 'Open guided tour',
    },
    hero: {
      badge: 'Zero-Cloud Local Privacy · 10 Languages',
      title: 'Understand every lab report in plain words.',
      subtitle:
        'Upload a PDF, photo, or pasted lab text to get calm, doctor-ready explanations, spoken alerts, and multi-report trend tracking in English, Telugu, and Hindi.',
      ctaUpload: 'Upload Lab Report',
      ctaSample: 'Try Sample Report',
    },
    upload: {
      eyebrow: 'Clinical Input Workbench',
      title: 'Upload or paste a medical report',
      subtitle:
        'Personal details like names, phone numbers, and IDs are scrubbed locally before analysis.',
      dropTitle: 'Drop your lab report here or tap to browse',
      dropHint: 'Supports PDF, PNG, JPG, WEBP, and TXT files',
      tabFile: 'Upload File',
      tabText: 'Paste Text',
      pastePlaceholder:
        'Paste lab report text here (for example: Hemoglobin 11.8 g/dL, Fasting Glucose 128 mg/dL)...',
      sampleCbc: 'CBC Sample',
      sampleDiabetes: 'Diabetes Sample',
      sampleNonMedical: 'Test Non-Medical',
      runAnalysis: 'Run Analysis',
      analyzing: 'Analyzing report...',
      fileLimitNote: 'Max 40 MB · PDF, image, or text',
      removeFile: 'Remove selected file',
      readyBadge: 'Ready to analyze',
      selectedFileLabel: 'Selected file',
      changeFile: 'Change file',
      errorEmpty: 'Please upload a medical report file or paste lab report text first.',
      supportedFormats: 'PDF · PNG · JPG · WEBP · TXT',
    },
    dashboard: {
      eyebrow: 'Clinical Report Summary',
      primaryFocus: 'Primary Focus',
      riskScore: 'Risk Score',
      riskLow: 'Low Attention',
      riskMedium: 'Medium Attention',
      riskHigh: 'High Attention',
      statusLow: 'Low',
      statusNormal: 'Normal',
      statusHigh: 'High',
      statusCritical: 'Critical',
      outOfRangeSummary: 'Values outside normal range',
      biomarkersTitle: 'Biomarker Breakdown',
      clinicalExplanation: 'Plain-Language Explanation',
      guidanceTitle: 'Practical Next Steps',
      doctorQuestionsTitle: 'Questions to Ask Your Doctor',
      listenSummary: 'Listen to Summary',
      listenAlert: 'Listen to Alert',
      stopAudio: 'Stop Audio',
      speaking: 'Speaking...',
      synthesizing: 'Preparing audio...',
      exportFhir: 'Export FHIR R4',
      validFhirBadge: 'Valid FHIR R4',
      shareLink: 'Share 24h Link',
      creatingShare: 'Creating link...',
      shareCopied: 'Share link copied to clipboard',
      shareExpires: 'Expires in 24h',
      shareRevoke: 'Revoke',
      shareRefreshViews: 'Refresh view count',
      shareViews: 'views',
      doctorPdf: 'Doctor Summary PDF',
      viewTrends: 'View Trends',
      copyQuestions: 'Copy Questions',
      copied: 'Copied',
      downloadSummary: 'Download Summary',
      printReport: 'Print Report',
      disclaimer:
        'Educational health guidance only — not a medical diagnosis or prescription. Please consult your doctor for clinical decisions.',
      alertBannerTitle: 'Key Result Alert',
    },
    timeline: {
      eyebrow: 'On-Device Longitudinal Care',
      title: 'Longitudinal Report Timeline',
      subtitle:
        'Compare lab values across dates with automatic unit normalization and >20% change alerts.',
      loadDemo: 'Load 3 Demo Reports',
      demoLoaded: 'Loaded 3 synthetic demo reports with mixed units.',
      emptyTitle: 'No saved reports yet',
      emptyState:
        'Analyze a report or load the 3 synthetic demo reports to see normalized biomarker trend lines.',
      significantChanges: 'Significant Changes (Latest Shift)',
      historicalShifts: 'Earlier Flagged Shifts',
      boundCrossed: 'Bound Crossed',
      gt20Change: '>20% Change',
      doctorSummaryPdf: 'Doctor Summary PDF',
      pdfDownloaded: 'Downloaded 1-page Doctor Summary PDF.',
      selectBiomarker: 'Select Biomarker',
      trackedCount: 'Tracked Biomarkers',
      reportsCount: 'Reports',
      allPatients: 'All Profiles',
      backToAnalyzer: 'Back to Analyzer',
      openReport: 'Open Report',
      latestLabel: 'Latest',
      refLabel: 'Normal Range',
      vsPrevious: 'vs previous',
      noSignificantChanges: 'No >20% jumps or reference-bound crossings between the latest two reports.',
      patientFilterLabel: 'Patient profile',
      rawConverted: 'Normalized from',
      dateRangeEmpty: 'No date span yet',
    },
    history: {
      title: 'Saved Reports',
      subtitle: 'Stored privately on this device inside your browser.',
      emptyTitle: 'No saved reports on this device',
      emptyState:
        'Every valid lab report you analyze is saved locally here for instant offline access.',
      exportJson: 'Export JSON',
      exportedNotice: 'Local backup JSON downloaded.',
      clearAll: 'Clear Local Data',
      clearConfirmTitle: 'Clear all local data?',
      clearConfirmDesc:
        'This permanently deletes all saved reports, chat messages, and cached audio from this browser.',
      confirmDelete: 'Delete',
      confirmClear: 'Yes, Clear All',
      cancel: 'Cancel',
      deleteReport: 'Delete report',
      close: 'Close saved reports drawer',
      newestFirst: 'Newest first',
      activeBadge: 'Open',
      markersCount: 'markers',
      openReport: 'Open report',
      clearedNotice: 'All local reports and history were cleared.',
      deletedNotice: 'Report deleted from this device.',
    },
    chat: {
      title: 'Ask About This Report',
      subtitle: 'Grounded only in the report currently open on screen.',
      placeholder: 'Ask a simple question about your report values...',
      send: 'Send',
      stop: 'Stop',
      voiceMode: 'Voice Mode',
      voiceModeOn: 'Voice replies on',
      voiceModeOff: 'Voice replies off',
      micStart: 'Start voice question',
      micStop: 'Stop listening',
      clearChat: 'Clear Chat',
      openChat: 'Open report assistant chat',
      closeChat: 'Close report assistant chat',
      thinking: 'Reading your report...',
      emptyPrompt: 'Tap a suggested question or speak into the microphone to begin.',
      speakReply: 'Read reply aloud',
      disclaimer:
        'Answers explain your report in plain language and do not replace a doctor.',
    },
    onboarding: {
      dialogLabel: 'MediScan AI Quick Tour',
      stepLabel: 'Step',
      ofLabel: 'of',
      step1Title: 'Choose Your Language',
      step1Desc:
        'Pick English, Telugu (తెలుగు), or Hindi (हिन्दी) anytime from the top bar so every button and explanation feels familiar.',
      step2Title: 'Upload Your Lab Report',
      step2Desc:
        'Upload a PDF or photo, or paste report text (up to 40 MB). Personal details like names and phone numbers are scrubbed locally.',
      step3Title: 'Understand & Listen Aloud',
      step3Desc:
        'Read calm, plain-language explanations or tap the Speaker button on the alert banner to hear key results read aloud.',
      step4Title: 'Track Trends Over Time',
      step4Desc:
        'Open Timeline to compare 5+ reports with automatic unit conversion and alerts when a value shifts over 20% or crosses a normal bound.',
      step5Title: 'Prepare for Your Doctor',
      step5Desc:
        'Download a 1-page Doctor Summary PDF, export FHIR R4 JSON, or create a 24-hour expiring link with view logs.',
      next: 'Next',
      back: 'Back',
      skip: 'Skip Tour',
      finish: 'Get Started',
      replay: 'Replay Tour',
      close: 'Close guided tour',
    },
    footer: {
      tagline: 'Clear, private lab report understanding for every family.',
      disclaimer:
        'Educational clinical decision support only — not a medical diagnosis or prescription.',
      navHeading: 'Navigation',
      links: 'Explore',
      builtBy: 'MediScan AI · Zero-Cloud Local-First Architecture',
    },
    doctors: {
      eyebrow: 'Verified AP Care Directory',
      title: 'Recommended Specialists & Hospitals',
      subtitle:
        'Matched locally to your report findings for fast consultation planning across Andhra Pradesh.',
      matchedFor: 'Matched for',
      generalFallback: 'Routine general physician follow-up',
      allCities: 'All Cities',
      filterCity: 'Filter by city',
      tapForAddress: 'Tap for address',
      hospitalAddress: 'Hospital Address',
      cityLabel: 'City',
      phoneLabel: 'Phone',
      timingsLabel: 'Timings',
      feesLabel: 'Consultation Fee',
      copyAddress: 'Copy Address',
      copied: 'Copied',
      openMaps: 'Open in Google Maps',
      close: 'Close doctor details',
      noDoctorsInCity: 'No matching specialists listed for this city yet.',
      showAllCities: 'Show All Cities',
      disclaimer:
        'Educational navigation only. Please confirm doctor availability, fees, and credentials directly with the hospital.',
      callHospital: 'Call Hospital',
      matchReason: 'Match reason',
    },
  },
  te: {
    nav: {
      brand: 'MediScan AI',
      overview: 'పరిచయం',
      pipeline: 'విధానం',
      analyzer: 'విశ్లేషణ',
      safeguards: 'భద్రత',
      timeline: 'టైమ్‌లైన్',
      history: 'పాత రిపోర్టులు',
      guide: 'గైడ్',
      languageLabel: 'భాష',
      menuOpen: 'మెనూ తెరవండి',
      menuClose: 'మెనూ మూసివేయండి',
      backToAnalyzer: 'విశ్లేషణకు తిరిగి వెళ్ళండి',
      openSavedReports: 'సేవ్ చేసిన రిపోర్టులు చూడండి',
      openTimeline: 'రిపోర్టుల టైమ్‌లైన్ తెరవండి',
      openGuide: 'గైడ్ టూర్ తెరవండి',
    },
    hero: {
      badge: 'మీ ఫోన్‌లోనే సురక్షితం · 10 భాషలు',
      title: 'మీ ల్యాబ్ రిపోర్ట్‌ను సులభమైన మాటల్లో అర్థం చేసుకోండి.',
      subtitle:
        'PDF, ఫోటో లేదా టెక్స్ట్ అప్‌లోడ్ చేయండి. తెలుగు, హిందీ మరియు ఇంగ్లీష్‌లో సరళమైన వివరణలు, వాయిస్ అలర్ట్‌లు మరియు పాత రిపోర్టుల పోలికలను వెంటనే పొందండి.',
      ctaUpload: 'రిపోర్ట్ అప్‌లోడ్ చేయండి',
      ctaSample: 'నమూనా రిపోర్ట్ చూడండి',
    },
    upload: {
      eyebrow: 'రిపోర్ట్ అప్‌లోడ్ కేంద్రం',
      title: 'మెడికల్ రిపోర్ట్ అప్‌లోడ్ లేదా పేస్ట్ చేయండి',
      subtitle:
        'పేరు, ఫోన్ నంబర్ మరియు ఐడి వంటి వ్యక్తిగత వివరాలు విశ్లేషణకు ముందే మీ పరికరంలోనే తొలగించబడతాయి.',
      dropTitle: 'ల్యాబ్ రిపోర్ట్‌ను ఇక్కడ వేయండి లేదా ఎంచుకోండి',
      dropHint: 'PDF, PNG, JPG, WEBP మరియు TXT ఫైళ్లకు మద్దతు ఉంటుంది',
      tabFile: 'ఫైల్ అప్‌లోడ్',
      tabText: 'టెక్స్ట్ పేస్ట్',
      pastePlaceholder:
        'ల్యాబ్ రిపోర్ట్ టెక్స్ట్ ఇక్కడ పేస్ట్ చేయండి (ఉదా: Hemoglobin 11.8 g/dL, Fasting Glucose 128 mg/dL)...',
      sampleCbc: 'CBC నమూనా',
      sampleDiabetes: 'షుగర్ నమూనా',
      sampleNonMedical: 'సాధారణ ఫైల్ పరీక్ష',
      runAnalysis: 'రిపోర్ట్ పరిశీలించండి',
      analyzing: 'రిపోర్ట్ పరిశీలిస్తున్నాము...',
      fileLimitNote: 'గరిష్టంగా 40 MB · PDF, ఫోటో లేదా టెక్స్ట్',
      removeFile: 'ఎంచుకున్న ఫైల్ తొలగించండి',
      readyBadge: 'పరిశీలనకు సిద్ధంగా ఉంది',
      selectedFileLabel: 'ఎంచుకున్న ఫైల్',
      changeFile: 'ఫైల్ మార్చండి',
      errorEmpty: 'దయచేసి ముందుగా మెడికల్ రిపోర్ట్ ఫైల్ అప్‌లోడ్ చేయండి లేదా టెక్స్ట్ పేస్ట్ చేయండి.',
      supportedFormats: 'PDF · PNG · JPG · WEBP · TXT',
    },
    dashboard: {
      eyebrow: 'రిపోర్ట్ సారాంశం',
      primaryFocus: 'ప్రధాన అంశం',
      riskScore: 'రిస్క్ స్కోర్',
      riskLow: 'తక్కువ జాగ్రత్త చాలు',
      riskMedium: 'మధ్యస్థ జాగ్రత్త అవసరం',
      riskHigh: 'ఎక్కువ జాగ్రత్త అవసరం',
      statusLow: 'తక్కువ',
      statusNormal: 'సాధారణం',
      statusHigh: 'ఎక్కువ',
      statusCritical: 'చాలా ఎక్కువ',
      outOfRangeSummary: 'సాధారణ స్థాయికి బయట ఉన్న విలువలు',
      biomarkersTitle: 'పరీక్షల విలువల వివరాలు',
      clinicalExplanation: 'సులభమైన వివరణ',
      guidanceTitle: 'తీసుకోవాల్సిన జాగ్రత్తలు',
      doctorQuestionsTitle: 'డాక్టర్‌ను అడగాల్సిన ప్రశ్నలు',
      listenSummary: 'సారాంశం వినండి',
      listenAlert: 'అలర్ట్ వినండి',
      stopAudio: 'ఆడియో ఆపండి',
      speaking: 'వినిపిస్తోంది...',
      synthesizing: 'ఆడియో సిద్ధమవుతోంది...',
      exportFhir: 'FHIR R4 డౌన్‌లోడ్',
      validFhirBadge: 'సరైన FHIR R4 ఫైల్',
      shareLink: '24 గం. లింక్ షేర్',
      creatingShare: 'లింక్ తయారవుతోంది...',
      shareCopied: 'షేర్ లింక్ కాపీ అయింది',
      shareExpires: '24 గంటల్లో ముగుస్తుంది',
      shareRevoke: 'లింక్ రద్దు చేయండి',
      shareRefreshViews: 'వీక్షణల సంఖ్య తాజాకరించండి',
      shareViews: 'సార్లు చూశారు',
      doctorPdf: 'డాక్టర్ సారాంశం PDF',
      viewTrends: 'ట్రెండ్స్ చూడండి',
      copyQuestions: 'ప్రశ్నలు కాపీ చేయండి',
      copied: 'కాపీ అయింది',
      downloadSummary: 'సారాంశం సేవ్ చేయండి',
      printReport: 'ప్రింట్ తీయండి',
      disclaimer:
        'ఇది కేవలం అవగాహన కోసం మాత్రమే — వైద్య నిర్ధారణ లేదా మందుల సూచన కాదు. దయచేసి మీ డాక్టర్‌ను సంప్రదించండి.',
      alertBannerTitle: 'ముఖ్య ఫలితాల అలర్ట్',
    },
    timeline: {
      eyebrow: 'మీ పరికరంలోనే రిపోర్టుల పోలిక',
      title: 'పాత రిపోర్టుల టైమ్‌లైన్',
      subtitle:
        'వివిధ తేదీల రిపోర్టుల విలువలను ఒకే యూనిట్‌లోకి మార్చి, 20% కంటే ఎక్కువ మార్పులను వెంటనే గుర్తించండి.',
      loadDemo: '3 నమూనా రిపోర్టులు లోడ్ చేయండి',
      demoLoaded: 'వేర్వేరు యూనిట్లతో 3 నమూనా రిపోర్టులు జోడించాము.',
      emptyTitle: 'ఇంకా సేవ్ చేసిన రిపోర్టులు లేవు',
      emptyState:
        'ట్రెండ్ గ్రాఫ్‌లు చూడటానికి ఒక రిపోర్ట్ పరిశీలించండి లేదా 3 నమూనా రిపోర్టులను లోడ్ చేయండి.',
      significantChanges: 'ముఖ్యమైన మార్పులు (తాజా రిపోర్ట్)',
      historicalShifts: 'ముందు జరిగిన ముఖ్య మార్పులు',
      boundCrossed: 'పరిమితి దాటింది',
      gt20Change: '20% కంటే ఎక్కువ మార్పు',
      doctorSummaryPdf: 'డాక్టర్ సారాంశం PDF',
      pdfDownloaded: '1 పేజీ డాక్టర్ సారాంశం PDF డౌన్‌లోడ్ అయింది.',
      selectBiomarker: 'పరీక్షను ఎంచుకోండి',
      trackedCount: 'గమనిస్తున్న పరీక్షలు',
      reportsCount: 'రిపోర్టులు',
      allPatients: 'అన్ని ప్రొఫైల్స్',
      backToAnalyzer: 'విశ్లేషణకు తిరిగి వెళ్ళండి',
      openReport: 'రిపోర్ట్ తెరవండి',
      latestLabel: 'తాజా విలువ',
      refLabel: 'సాధారణ పరిమితి',
      vsPrevious: 'ముందు రిపోర్ట్‌తో పోలిస్తే',
      noSignificantChanges: 'తాజా రెండు రిపోర్టుల మధ్య 20% పైగా మార్పు లేదా పరిమితి దాటడం లేదు.',
      patientFilterLabel: 'రోగి ప్రొఫైల్',
      rawConverted: 'దీని నుండి మార్చాము:',
      dateRangeEmpty: 'ఇంకా తేదీలు లేవు',
    },
    history: {
      title: 'సేవ్ చేసిన రిపోర్టులు',
      subtitle: 'ఇవి మీ బ్రౌజర్‌లో మాత్రమే సురక్షితంగా ఉంటాయి.',
      emptyTitle: 'ఈ పరికరంలో రిపోర్టులు ఇంకా లేవు',
      emptyState:
        'మీరు పరిశీలించిన ప్రతి మెడికల్ రిపోర్ట్ ఇక్కడ సురక్షితంగా సేవ్ అవుతుంది. ఎప్పుడైనా వెంటనే తెరవవచ్చు.',
      exportJson: 'JSON డౌన్‌లోడ్',
      exportedNotice: 'బ్యాకప్ JSON ఫైల్ డౌన్‌లోడ్ అయింది.',
      clearAll: 'డేటా అంతా తొలగించండి',
      clearConfirmTitle: 'మొత్తం స్థానిక డేటాను తొలగించాలా?',
      clearConfirmDesc:
        'దీంతో ఈ బ్రౌజర్‌లో సేవ్ చేసిన రిపోర్టులు, చాట్ సందేశాలు మరియు ఆడియో క్లిప్‌లు శాశ్వతంగా తొలగిపోతాయి.',
      confirmDelete: 'తొలగించండి',
      confirmClear: 'అవును, అన్నీ తొలగించండి',
      cancel: 'రద్దు చేయండి',
      deleteReport: 'రిపోర్ట్ తొలగించండి',
      close: 'సేవ్ చేసిన రిపోర్టుల ప్యానెల్ మూసివేయండి',
      newestFirst: 'తాజావి ముందుగా',
      activeBadge: 'తెరిచి ఉంది',
      markersCount: 'పరీక్షలు',
      openReport: 'రిపోర్ట్ తెరవండి',
      clearedNotice: 'స్థానిక రిపోర్టులు మరియు చరిత్ర అంతా తొలగించాము.',
      deletedNotice: 'రిపోర్ట్ ఈ పరికరం నుండి తొలగించబడింది.',
    },
    chat: {
      title: 'ఈ రిపోర్ట్ గురించి అడగండి',
      subtitle: 'ప్రస్తుతం తెరిచి ఉన్న రిపోర్ట్ ఆధారంగా మాత్రమే సమాధానాలు ఇస్తాము.',
      placeholder: 'మీ రిపోర్ట్ విలువల గురించి సులభమైన ప్రశ్న అడగండి...',
      send: 'పంపండి',
      stop: 'ఆపండి',
      voiceMode: 'వాయిస్ మోడ్',
      voiceModeOn: 'వాయిస్ సమాధానాలు ఆన్',
      voiceModeOff: 'వాయిస్ సమాధానాలు ఆఫ్',
      micStart: 'మాట్లాడి ప్రశ్న అడగండి',
      micStop: 'వినడం ఆపండి',
      clearChat: 'చాట్ క్లియర్ చేయండి',
      openChat: 'రిపోర్ట్ అసిస్టెంట్ చాట్ తెరవండి',
      closeChat: 'రిపోర్ట్ అసిస్టెంట్ చాట్ మూసివేయండి',
      thinking: 'మీ రిపోర్ట్ చదువుతున్నాము...',
      emptyPrompt: 'ప్రారంభించడానికి కింది ప్రశ్నను నొక్కండి లేదా మైక్‌లో మాట్లాడండి.',
      speakReply: 'సమాధానం వినిపించండి',
      disclaimer:
        'ఈ సమాధానాలు రిపోర్ట్‌ను సులభంగా అర్థం చేసుకోవడానికి మాత్రమే — డాక్టర్ సలహాకు ప్రత్యామ్నాయం కాదు.',
    },
    onboarding: {
      dialogLabel: 'MediScan AI చిన్న గైడ్',
      stepLabel: 'దశ',
      ofLabel: 'లో',
      step1Title: 'మీ భాషను ఎంచుకోండి',
      step1Desc:
        'పై బార్ నుండి ఎప్పుడైనా ఇంగ్లీష్, తెలుగు లేదా హిందీని ఎంచుకోవచ్చు. ప్రతి బటన్ మరియు వివరణ మీ భాషలోనే కనిపిస్తాయి.',
      step2Title: 'మీ ల్యాబ్ రిపోర్ట్ అప్‌లోడ్ చేయండి',
      step2Desc:
        'PDF లేదా ఫోటో అప్‌లోడ్ చేయండి లేదా టెక్స్ట్ పేస్ట్ చేయండి (గరిష్టంగా 40 MB). పేరు మరియు ఫోన్ నంబర్ మీ ఫోన్‌లోనే తొలగించబడతాయి.',
      step3Title: 'అర్థం చేసుకోండి & వినండి',
      step3Desc:
        'సులభమైన మాటల్లో వివరణలు చదవండి లేదా ముఖ్య అలర్ట్ వినడానికి స్పీకర్ బటన్ నొక్కండి.',
      step4Title: 'కాలక్రమేణా మార్పులు చూడండి',
      step4Desc:
        'టైమ్‌లైన్ తెరిచి 5+ రిపోర్టులను పోల్చండి. వేర్వేరు యూనిట్లు ఆటోమేటిక్‌గా సరిచేయబడి 20% పైగా మార్పులు వెంటనే కనిపిస్తాయి.',
      step5Title: 'డాక్టర్‌ను కలిసే ముందు సిద్ధం కండి',
      step5Desc:
        '1 పేజీ డాక్టర్ సారాంశం PDF డౌన్‌లోడ్ చేయండి, FHIR R4 JSON సేవ్ చేయండి లేదా 24 గంటల సురక్షిత లింక్ షేర్ చేయండి.',
      next: 'తర్వాత',
      back: 'వెనక్కి',
      skip: 'వదిలేయండి',
      finish: 'ప్రారంభించండి',
      replay: 'గైడ్ మళ్ళీ చూడండి',
      close: 'గైడ్ మూసివేయండి',
    },
    footer: {
      tagline: 'ప్రతి కుటుంబానికి సులభమైన, సురక్షితమైన మెడికల్ రిపోర్ట్ అవగాహన.',
      disclaimer:
        'ఇది కేవలం అవగాహన కోసం మాత్రమే — వైద్య నిర్ధారణ లేదా మందుల సూచన కాదు.',
      navHeading: 'నావిగేషన్',
      links: 'చూడండి',
      builtBy: 'MediScan AI · మీ పరికరంలోనే సురక్షిత ఆర్కిటెక్చర్',
    },
    doctors: {
      eyebrow: 'ధృవీకరించిన ఆంధ్రప్రదేశ్ డాక్టర్ల జాబితా',
      title: 'మీ రిపోర్ట్‌కు సరిపోయే డాక్టర్లు & హాస్పిటళ్లు',
      subtitle:
        'మీ రిపోర్ట్ విలువల ఆధారంగా తగిన స్పెషలిస్ట్ డాక్టర్లను మరియు హాస్పిటళ్లను ఇక్కడ చూపిస్తున్నాము.',
      matchedFor: 'వీటి కోసం సూచించాము',
      generalFallback: 'సాధారణ వైద్యుని సంప్రదింపు',
      allCities: 'అన్ని నగరాలు',
      filterCity: 'నగరం వారీగా వడపోత',
      tapForAddress: 'చిరునామా చూడండి',
      hospitalAddress: 'హాస్పిటల్ చిరునామా',
      cityLabel: 'నగరం',
      phoneLabel: 'ఫోన్ నంబర్',
      timingsLabel: 'సమయాలు',
      feesLabel: 'కన్సల్టేషన్ ఫీజు',
      copyAddress: 'చిరునామా కాపీ చేయండి',
      copied: 'కాపీ అయింది',
      openMaps: 'Google Maps లో తెరవండి',
      close: 'డాక్టర్ వివరాలు మూసివేయండి',
      noDoctorsInCity: 'ఈ నగరంలో సరిపోయే డాక్టర్లు ఇంకా జాబితాలో లేరు.',
      showAllCities: 'అన్ని నగరాలు చూపించండి',
      disclaimer:
        'ఇది కేవలం సమాచారం కోసం మాత్రమే. దయచేసి అపాయింట్‌మెంట్, ఫీజు మరియు వివరాలను నేరుగా హాస్పిటల్‌తో నిర్ధారించుకోండి.',
      callHospital: 'హాస్పిటల్‌కు కాల్ చేయండి',
      matchReason: 'సూచన కారణం',
    },
  },
  hi: {
    nav: {
      brand: 'MediScan AI',
      overview: 'परिचय',
      pipeline: 'प्रक्रिया',
      analyzer: 'विश्लेषण',
      safeguards: 'सुरक्षा',
      timeline: 'टाइमलाइन',
      history: 'पुरानी रिपोर्ट',
      guide: 'गाइड',
      languageLabel: 'भाषा',
      menuOpen: 'मेनू खोलें',
      menuClose: 'मेनू बंद करें',
      backToAnalyzer: 'विश्लेषण पर लौटें',
      openSavedReports: 'सहेजी गई रिपोर्ट देखें',
      openTimeline: 'रिपोर्ट टाइमलाइन खोलें',
      openGuide: 'गाइड टूर खोलें',
    },
    hero: {
      badge: 'आपके डिवाइस पर सुरक्षित · 10 भाषाएँ',
      title: 'अपनी लैब रिपोर्ट को सरल भाषा में समझें।',
      subtitle:
        'PDF, फोटो या रिपोर्ट का टेक्स्ट डालें और हिंदी, तेलुगु व अंग्रेजी में आसान समझ, बोलकर अलर्ट और पुरानी रिपोर्ट की तुलना तुरंत पाएं।',
      ctaUpload: 'रिपोर्ट अपलोड करें',
      ctaSample: 'नमूना रिपोर्ट देखें',
    },
    upload: {
      eyebrow: 'रिपोर्ट अपलोड केंद्र',
      title: 'मेडिकल रिपोर्ट अपलोड या पेस्ट करें',
      subtitle:
        'नाम, फोन नंबर और आईडी जैसी निजी जानकारी विश्लेषण से पहले ही आपके डिवाइस पर हटा दी जाती है।',
      dropTitle: 'अपनी लैब रिपोर्ट यहाँ छोड़ें या चुनने के लिए टैप करें',
      dropHint: 'PDF, PNG, JPG, WEBP और TXT फ़ाइलें समर्थित हैं',
      tabFile: 'फ़ाइल अपलोड',
      tabText: 'टेक्स्ट पेस्ट करें',
      pastePlaceholder:
        'यहाँ लैब रिपोर्ट का टेक्स्ट पेस्ट करें (जैसे: Hemoglobin 11.8 g/dL, Fasting Glucose 128 mg/dL)...',
      sampleCbc: 'CBC नमूना',
      sampleDiabetes: 'शुगर नमूना',
      sampleNonMedical: 'गैर-मेडिकल जाँच',
      runAnalysis: 'रिपोर्ट जाँचें',
      analyzing: 'रिपोर्ट पढ़ी जा रही है...',
      fileLimitNote: 'अधिकतम 40 MB · PDF, फोटो या टेक्स्ट',
      removeFile: 'चुनी हुई फ़ाइल हटाएँ',
      readyBadge: 'जाँच के लिए तैयार',
      selectedFileLabel: 'चुनी हुई फ़ाइल',
      changeFile: 'फ़ाइल बदलें',
      errorEmpty: 'कृपया पहले मेडिकल रिपोर्ट की फ़ाइल अपलोड करें या टेक्स्ट पेस्ट करें।',
      supportedFormats: 'PDF · PNG · JPG · WEBP · TXT',
    },
    dashboard: {
      eyebrow: 'रिपोर्ट सारांश',
      primaryFocus: 'मुख्य ध्यान',
      riskScore: 'रिस्क स्कोर',
      riskLow: 'कम ध्यान आवश्यक',
      riskMedium: 'मध्यम ध्यान आवश्यक',
      riskHigh: 'अधिक ध्यान आवश्यक',
      statusLow: 'कम',
      statusNormal: 'सामान्य',
      statusHigh: 'अधिक',
      statusCritical: 'अत्यधिक गंभीर',
      outOfRangeSummary: 'सामान्य सीमा से बाहर के मान',
      biomarkersTitle: 'जाँच मानों का विवरण',
      clinicalExplanation: 'सरल भाषा में व्याख्या',
      guidanceTitle: 'अगले उपयोगी कदम',
      doctorQuestionsTitle: 'डॉक्टर से पूछने योग्य सवाल',
      listenSummary: 'सारांश सुनें',
      listenAlert: 'अलर्ट सुनें',
      stopAudio: 'ऑडियो रोकें',
      speaking: 'बोल रहे हैं...',
      synthesizing: 'ऑडियो तैयार हो रहा है...',
      exportFhir: 'FHIR R4 डाउनलोड',
      validFhirBadge: 'मान्य FHIR R4 फ़ाइल',
      shareLink: '24 घंटे का लिंक शेयर करें',
      creatingShare: 'लिंक बन रहा है...',
      shareCopied: 'शेयर लिंक कॉपी हो गया',
      shareExpires: '24 घंटे में समाप्त होगा',
      shareRevoke: 'लिंक बंद करें',
      shareRefreshViews: 'देखने की संख्या ताज़ा करें',
      shareViews: 'बार देखा गया',
      doctorPdf: 'डॉक्टर सारांश PDF',
      viewTrends: 'ट्रेंड देखें',
      copyQuestions: 'सवाल कॉपी करें',
      copied: 'कॉपी हो गया',
      downloadSummary: 'सारांश डाउनलोड करें',
      printReport: 'प्रिंट करें',
      disclaimer:
        'यह केवल जानकारी और समझ के लिए है — किसी बीमारी का निदान या दवा का पर्चा नहीं है। कृपया अपने डॉक्टर से सलाह लें।',
      alertBannerTitle: 'मुख्य परिणाम अलर्ट',
    },
    timeline: {
      eyebrow: 'आपके डिवाइस पर ट्रेंड तुलना',
      title: 'रिपोर्ट टाइमलाइन',
      subtitle:
        'अलग-अलग तारीखों की रिपोर्ट के मान एक ही यूनिट में मिलाकर देखें और 20% से बड़े बदलाव तुरंत पहचानें।',
      loadDemo: '3 डेमो रिपोर्ट लोड करें',
      demoLoaded: 'अलग-अलग यूनिट वाली 3 डेमो रिपोर्ट जोड़ दी गई हैं।',
      emptyTitle: 'अभी कोई रिपोर्ट सहेजी नहीं गई',
      emptyState:
        'ट्रेंड ग्राफ़ देखने के लिए कोई रिपोर्ट जाँचें या 3 डेमो रिपोर्ट लोड करें।',
      significantChanges: 'बड़े बदलाव (ताज़ा तुलना)',
      historicalShifts: 'पहले हुए महत्वपूर्ण बदलाव',
      boundCrossed: 'सीमा पार हुई',
      gt20Change: '20% से अधिक बदलाव',
      doctorSummaryPdf: 'डॉक्टर सारांश PDF',
      pdfDownloaded: '1 पेज की डॉक्टर सारांश PDF डाउनलोड हो गई।',
      selectBiomarker: 'जाँच चुनें',
      trackedCount: 'देखी जा रही जाँचें',
      reportsCount: 'रिपोर्ट',
      allPatients: 'सभी प्रोफ़ाइल',
      backToAnalyzer: 'विश्लेषण पर लौटें',
      openReport: 'रिपोर्ट खोलें',
      latestLabel: 'ताज़ा मान',
      refLabel: 'सामान्य सीमा',
      vsPrevious: 'पिछली रिपोर्ट से',
      noSignificantChanges:
        'पिछली दो रिपोर्ट के बीच कोई 20% से अधिक बदलाव या सीमा पार नहीं हुई है।',
      patientFilterLabel: 'मरीज़ प्रोफ़ाइल',
      rawConverted: 'इस मान से बदला गया:',
      dateRangeEmpty: 'अभी कोई तारीख नहीं',
    },
    history: {
      title: 'सहेजी गई रिपोर्ट',
      subtitle: 'ये केवल आपके ब्राउज़र में निजी रूप से सहेजी जाती हैं।',
      emptyTitle: 'इस डिवाइस पर अभी कोई रिपोर्ट नहीं है',
      emptyState:
        'आप जो भी मेडिकल रिपोर्ट जाँचते हैं वह ऑफ़लाइन दोबारा देखने के लिए यहाँ सुरक्षित सहेजी जाती है।',
      exportJson: 'JSON डाउनलोड',
      exportedNotice: 'लोकल बैकअप JSON डाउनलोड हो गया।',
      clearAll: 'सारा डेटा हटाएँ',
      clearConfirmTitle: 'क्या सारा लोकल डेटा हटा दें?',
      clearConfirmDesc:
        'इससे इस ब्राउज़र में सहेजी गई सभी रिपोर्ट, चैट और ऑडियो स्थायी रूप से हट जाएँगे।',
      confirmDelete: 'हटाएँ',
      confirmClear: 'हाँ, सब हटाएँ',
      cancel: 'रद्द करें',
      deleteReport: 'रिपोर्ट हटाएँ',
      close: 'सहेजी गई रिपोर्ट बंद करें',
      newestFirst: 'नई रिपोर्ट पहले',
      activeBadge: 'खुली है',
      markersCount: 'जाँचें',
      openReport: 'रिपोर्ट खोलें',
      clearedNotice: 'सारा लोकल डेटा हटा दिया गया।',
      deletedNotice: 'रिपोर्ट इस डिवाइस से हटा दी गई।',
    },
    chat: {
      title: 'इस रिपोर्ट के बारे में पूछें',
      subtitle: 'जवाब केवल अभी खुली रिपोर्ट के आधार पर दिए जाते हैं।',
      placeholder: 'अपनी रिपोर्ट के मानों के बारे में सरल सवाल पूछें...',
      send: 'भेजें',
      stop: 'रोकें',
      voiceMode: 'वॉइस मोड',
      voiceModeOn: 'आवाज़ में जवाब चालू',
      voiceModeOff: 'आवाज़ में जवाब बंद',
      micStart: 'बोलकर सवाल पूछें',
      micStop: 'सुनना बंद करें',
      clearChat: 'चैट साफ़ करें',
      openChat: 'रिपोर्ट सहायक चैट खोलें',
      closeChat: 'रिपोर्ट सहायक चैट बंद करें',
      thinking: 'आपकी रिपोर्ट पढ़ रहे हैं...',
      emptyPrompt: 'शुरू करने के लिए किसी सवाल पर टैप करें या माइक में बोलें।',
      speakReply: 'जवाब बोलकर सुनाएँ',
      disclaimer:
        'ये जवाब रिपोर्ट को आसान बनाने के लिए हैं — ये डॉक्टर की सलाह का विकल्प नहीं हैं।',
    },
    onboarding: {
      dialogLabel: 'MediScan AI छोटा गाइड',
      stepLabel: 'चरण',
      ofLabel: 'में से',
      step1Title: 'अपनी भाषा चुनें',
      step1Desc:
        'ऊपर बार से कभी भी अंग्रेज़ी, तेलुगु या हिंदी चुनें ताकि हर बटन और समझ आसान लगे।',
      step2Title: 'अपनी लैब रिपोर्ट अपलोड करें',
      step2Desc:
        'PDF या फोटो अपलोड करें या टेक्स्ट पेस्ट करें (40 MB तक)। नाम और फोन जैसी निजी जानकारी आपके डिवाइस पर ही हटाई जाती है।',
      step3Title: 'समझें और बोलकर सुनें',
      step3Desc:
        'सरल भाषा में व्याख्या पढ़ें या मुख्य अलर्ट सुनने के लिए स्पीकर बटन दबाएँ।',
      step4Title: 'समय के साथ बदलाव देखें',
      step4Desc:
        'टाइमलाइन खोलकर 5+ रिपोर्ट की तुलना करें। यूनिट अपने आप मिलती हैं और 20% से बड़े बदलाव तुरंत दिखते हैं।',
      step5Title: 'डॉक्टर के पास जाने से पहले तैयार रहें',
      step5Desc:
        '1 पेज की डॉक्टर सारांश PDF डाउनलोड करें, FHIR R4 JSON निकालें या 24 घंटे का सुरक्षित लिंक शेयर करें।',
      next: 'आगे',
      back: 'पीछे',
      skip: 'छोड़ें',
      finish: 'शुरू करें',
      replay: 'गाइड फिर देखें',
      close: 'गाइड बंद करें',
    },
    footer: {
      tagline: 'हर परिवार के लिए सरल और निजी मेडिकल रिपोर्ट समझ।',
      disclaimer:
        'यह केवल शैक्षणिक सहायता के लिए है — किसी बीमारी का निदान या दवा का पर्चा नहीं है।',
      navHeading: 'नेविगेशन',
      links: 'देखें',
      builtBy: 'MediScan AI · आपके डिवाइस पर सुरक्षित संरचना',
    },
    doctors: {
      eyebrow: 'सत्यापित आंध्र प्रदेश डॉक्टर निर्देशिका',
      title: 'आपकी रिपोर्ट के लिए उपयुक्त डॉक्टर और अस्पताल',
      subtitle:
        'आपकी रिपोर्ट के मानों के आधार पर पास के उपयुक्त विशेषज्ञ डॉक्टर और अस्पताल यहाँ दिखाए गए हैं।',
      matchedFor: 'इनके लिए सुझाव',
      generalFallback: 'सामान्य चिकित्सक परामर्श',
      allCities: 'सभी शहर',
      filterCity: 'शहर के अनुसार चुनें',
      tapForAddress: 'पता देखें',
      hospitalAddress: 'अस्पताल का पता',
      cityLabel: 'शहर',
      phoneLabel: 'फ़ोन नंबर',
      timingsLabel: 'समय',
      feesLabel: 'परामर्श शुल्क',
      copyAddress: 'पता कॉपी करें',
      copied: 'कॉपी हो गया',
      openMaps: 'Google Maps में खोलें',
      close: 'डॉक्टर विवरण बंद करें',
      noDoctorsInCity: 'इस शहर में अभी उपयुक्त विशेषज्ञ उपलब्ध नहीं हैं।',
      showAllCities: 'सभी शहर दिखाएँ',
      disclaimer:
        'यह केवल मार्गदर्शन के लिए है। कृपया डॉक्टर की उपलब्धता, शुल्क और विवरण सीधे अस्पताल से सत्यापित करें।',
      callHospital: 'अस्पताल को कॉल करें',
      matchReason: 'सुझाव का कारण',
    },
  },
};

function normalizeUiLanguageCode(langCode?: string | null): UiLanguageCode {
  if (!langCode || typeof langCode !== 'string') {
    return 'en';
  }
  const base = langCode.trim().toLowerCase().replace(/_/g, '-').split('-')[0];
  if (base === 'te') return 'te';
  if (base === 'hi') return 'hi';
  return 'en';
}

export function getUiStrings(langCode?: string | null): UiStrings {
  return UI_TRANSLATIONS[normalizeUiLanguageCode(langCode)];
}

export function buildRiskAlertScript(
  langCode: string | null | undefined,
  riskLevel: string,
  riskScore: number,
  outOfRangeCount: number
): string {
  const code = normalizeUiLanguageCode(langCode);
  const safeScore = Number.isFinite(riskScore) ? Math.round(riskScore) : 0;
  const safeCount =
    Number.isFinite(outOfRangeCount) && outOfRangeCount > 0
      ? Math.round(outOfRangeCount)
      : 0;
  const safeLevel = riskLevel?.trim() || 'Low';

  if (code === 'te') {
    return `మీ రిపోర్ట్‌లో ${safeCount} విలువలు సాధారణ స్థాయి కంటే భిన్నంగా ఉన్నాయి. రిస్క్ స్కోర్ ${safeScore}.`;
  }
  if (code === 'hi') {
    return `आपकी रिपोर्ट में ${safeCount} मान सामान्य सीमा से बाहर हैं। रिस्क स्कोर ${safeScore} है।`;
  }
  return `Attention level is ${safeLevel}. Risk score is ${safeScore} out of 100. ${safeCount} values are outside the normal range.`;
}

export function formatCountLabel(
  count: number,
  singular: string,
  plural: string
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
