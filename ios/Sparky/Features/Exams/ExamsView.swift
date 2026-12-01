import SwiftUI
import UniformTypeIdentifiers
import UIKit

struct ExamsView: View {
    let contentStore: ContentStore
    let progressStore: ProgressStore

    @Environment(AppRouter.self) private var router
    @AppStorage(ExamLibraryPreferences.storageKey)
    private var hiddenExamIDsStorage = ExamLibraryPreferences.defaultStorageValue
    @State private var searchText = ""
    @State private var path: [String] = []

    private var visibleExams: [ExamIndexEntry] {
        ExamLibraryPreferences.visibleExams(
            in: contentStore.catalog,
            storageValue: hiddenExamIDsStorage
        )
    }

    private var filteredExams: [ExamIndexEntry] {
        guard !searchText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            return visibleExams
        }
        let query = searchText.localizedLowercase
        return visibleExams.filter {
            $0.title.localizedLowercase.contains(query) ||
            $0.subtitle.localizedLowercase.contains(query) ||
            $0.description.localizedLowercase.contains(query)
        }
    }

    var body: some View {
        NavigationStack(path: $path) {
            ZStack {
                SparkyBackdrop()

                ScrollView {
                    LazyVStack(spacing: 12) {
                        SparkyPageHeader("Exams", subtitle: "Practice tests with worked answers") {
                            SparkyAccountToolbarItem()
                        }
                        SparkySearchField(prompt: "Search exams", text: $searchText)
                            .padding(.bottom, 6)
                        ForEach(filteredExams) { exam in
                            NavigationLink(value: exam.id) {
                                ExamCatalogCard(
                                    exam: exam,
                                    completedTests: completedTests(for: exam),
                                    answeredQuestions: answeredQuestions(for: exam)
                                )
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.horizontal, SparkyLayout.pageInset)
                    .padding(.bottom, 28)
                }
                .scrollIndicators(.hidden)
            }
            .navigationTitle("Exams")
            .toolbar(.hidden, for: .navigationBar)
            .scrollDismissesKeyboard(.interactively)
            .navigationDestination(for: String.self) { examID in
                ExamDetailView(
                    examID: examID,
                    contentStore: contentStore,
                    progressStore: progressStore
                )
            }
            .onAppear { openPendingExamIfNeeded() }
            .onChange(of: router.pendingExamID) { _, _ in openPendingExamIfNeeded() }
        }
    }

    private func completedTests(for exam: ExamIndexEntry) -> Int {
        exam.tests.reduce(into: 0) { count, test in
            if progressStore.progress(examID: exam.id, testID: test.id).submitted {
                count += 1
            }
        }
    }

    private func answeredQuestions(for exam: ExamIndexEntry) -> Int {
        exam.tests.reduce(into: 0) { count, test in
            count += progressStore.progress(examID: exam.id, testID: test.id).answers.count
        }
    }

    private func openPendingExamIfNeeded() {
        guard let examID = router.pendingExamID,
              contentStore.examIndex(id: examID) != nil else { return }
        path = [examID]
        router.clearPendingExam(examID)
    }
}

private struct ExamCatalogCard: View {
    let exam: ExamIndexEntry
    let completedTests: Int
    let answeredQuestions: Int

    private var progress: Double {
        guard exam.testCount > 0 else { return 0 }
        return Double(completedTests) / Double(exam.testCount)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top, spacing: 13) {
                ZStack {
                    RoundedRectangle(cornerRadius: 15, style: .continuous)
                        .fill(Color.sparkyAccentSoft)
                    Image(systemName: examSymbol)
                        .font(.title3.weight(.semibold))
                        .foregroundStyle(Color.sparkyAccentText)
                }
                .frame(width: 50, height: 50)

                VStack(alignment: .leading, spacing: 4) {
                    Text(exam.title)
                        .font(.sparky(.headline))
                        .foregroundStyle(Color.sparkyText)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(exam.subtitle)
                        .font(.sparky(.caption))
                        .foregroundStyle(Color.sparkyMuted)
                        .lineLimit(2)
                }
                Spacer(minLength: 4)
                Image(systemName: "chevron.right")
                    .font(.caption.bold())
                    .foregroundStyle(Color.sparkyMuted)
            }

            HStack(spacing: 8) {
                TagChip(title: "\(exam.testCount) test\(exam.testCount == 1 ? "" : "s")")
                TagChip(title: "\(exam.questionCount) questions")
                TagChip(title: "\(Int(exam.passPercent * 100))% pass")
            }

            if completedTests > 0 || answeredQuestions > 0 {
                HStack(spacing: 11) {
                    SparkyProgressTrack(value: progress)
                    Text(completedTests == exam.testCount ? "Complete" : "\(completedTests)/\(exam.testCount) complete")
                        .font(.sparky(.caption, weight: .semibold))
                        .foregroundStyle(Color.sparkyMuted)
                }
            }
        }
        .sparkyCard(padding: 15)
        .contentShape(Rectangle())
    }

    private var examSymbol: String {
        switch exam.id {
        case "building-regulations":
            return "house"
        case "18th-edition":
            return "book.closed"
        case "fundamental-inspection-testing", "initial-verification", "periodic-inspection":
            return "magnifyingglass.circle"
        case "pat-testing":
            return "powerplug"
        case "ecs-health-safety":
            return "cross.case"
        default:
            return "checklist"
        }
    }
}

private struct ExamDetailView: View {
    let examID: String
    let contentStore: ContentStore
    let progressStore: ProgressStore

    @Environment(AppRouter.self) private var router

    @State private var exam: Exam?
    @State private var loadError: String?
    @State private var previewTest: ExamTest?

    var body: some View {
        ZStack {
            SparkyBackdrop()

            if let exam {
                ScrollView {
                    LazyVStack(spacing: 16) {
                        detailHero(exam)
                        priorities(exam)

                        HStack {
                            SparkySectionHeader(
                                eyebrow: "Mock tests",
                                title: exam.tests.count == 1 ? "Your test" : "Choose a test",
                                detail: "Progress saves offline"
                            )
                            Spacer()
                        }

                        ForEach(exam.tests) { test in
                            NavigationLink {
                                ExamSessionView(
                                    exam: exam,
                                    test: test,
                                    progressStore: progressStore
                                )
                            } label: {
                                TestCard(
                                    exam: exam,
                                    test: test,
                                    progressStore: progressStore
                                )
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.horizontal, SparkyLayout.pageInset)
                    .padding(.bottom, 28)
                }
                .scrollIndicators(.hidden)
            } else if let loadError {
                ContentUnavailableCard(
                    title: "Exam unavailable",
                    message: loadError,
                    symbol: "exclamationmark.triangle"
                )
            } else {
                LoadingStateView(title: "Loading exam")
            }
        }
        .navigationTitle(contentStore.examIndex(id: examID)?.title ?? "Exam")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(item: $previewTest) { test in
            if let exam {
                ExamSessionView(exam: exam, test: test, progressStore: progressStore)
            }
        }
        .task { loadExam() }
    }

    private func loadExam() {
        guard exam == nil, loadError == nil else { return }
        do {
            let loadedExam = try contentStore.loadExam(id: examID)
            exam = loadedExam
            if let testID = router.pendingTestID,
               let test = loadedExam.test(id: testID) {
                previewTest = test
                router.clearPendingTest(testID)
            }
        } catch {
            loadError = error.localizedDescription
        }
    }

    private func detailHero(_ exam: Exam) -> some View {
        VStack(alignment: .leading, spacing: 15) {
            SparkyEyebrow(text: "Practice exam")
            Text(exam.title)
                .font(.sparkySerif(.largeTitle))
                .tracking(-0.4)
                .foregroundStyle(Color.sparkyText)
                .tracking(-1)
            Text(exam.description)
                .font(.sparky(.subheadline))
                .foregroundStyle(Color.sparkyMuted)
            HStack(spacing: 10) {
                MetricTile(label: "Pass mark", value: "\(Int(exam.passPercent * 100))%")
                MetricTile(label: "Tests", value: "\(exam.tests.count)")
                MetricTile(label: "Mode", value: "Offline")
            }
        }
        .sparkyCard(padding: 18)
    }

    private func priorities(_ exam: Exam) -> some View {
        DisclosureGroup("What these tests cover") {
            VStack(alignment: .leading, spacing: 9) {
                ForEach(exam.priorities, id: \.self) { priority in
                    Label(priority, systemImage: "scope")
                        .font(.sparky(.caption))
                        .foregroundStyle(Color.sparkyMuted)
                }
            }
            .padding(.top, 10)
        }
        .font(.sparky(.subheadline, weight: .semibold))
        .foregroundStyle(Color.sparkyText)
        .sparkyCard(padding: 15)
    }
}

private struct TestCard: View {
    let exam: Exam
    let test: ExamTest
    let progressStore: ProgressStore

    private var progress: ExamVariantProgress {
        progressStore.progress(examID: exam.id, testID: test.id)
    }

    private var score: ExamScore {
        progressStore.score(for: test, in: exam)
    }

    var body: some View {
        HStack(spacing: 14) {
            ZStack {
                Circle()
                    .fill(progress.submitted ? Color.sparkySuccess.opacity(0.16) : Color.sparkyAccentSoft)
                Image(systemName: progress.submitted ? "checkmark" : "pencil.line")
                    .font(.headline.bold())
                    .foregroundStyle(progress.submitted ? Color.sparkySuccess : Color.sparkyAccentText)
            }
            .frame(width: 48, height: 48)

            VStack(alignment: .leading, spacing: 5) {
                Text(test.title)
                    .font(.sparky(.headline))
                    .foregroundStyle(Color.sparkyText)
                if progress.submitted {
                    Text("\(score.correct)/\(score.total) · \(score.percentage, format: .percent.precision(.fractionLength(0)))")
                        .font(.sparky(.subheadline, weight: .semibold).monospacedDigit())
                        .foregroundStyle(score.passed ? Color.sparkySuccess : Color.sparkyDanger)
                } else if progress.answers.isEmpty {
                    Text("\(test.questionCount) questions · Not started")
                        .font(.sparky(.caption))
                        .foregroundStyle(Color.sparkyMuted)
                } else {
                    Text("Continue · \(progress.answers.count)/\(test.questionCount) answered")
                        .font(.sparky(.caption, weight: .semibold))
                        .foregroundStyle(Color.sparkyAccentText)
                }
            }
            Spacer()
            Text(progress.submitted ? "Review" : (progress.answers.isEmpty ? "Start" : "Resume"))
                .font(.sparky(.caption, weight: .bold))
                .foregroundStyle(Color.sparkyAccentText)
            Image(systemName: "chevron.right")
                .font(.caption.bold())
                .foregroundStyle(Color.sparkyMuted)
        }
        .sparkyCard(padding: 15)
        .contentShape(Rectangle())
    }
}

private struct ExamSessionView: View {
    let exam: Exam
    let test: ExamTest
    let progressStore: ProgressStore

    @Environment(\.dismiss) private var dismiss
    @Environment(ContentStore.self) private var contentStore
    @Environment(AuthStore.self) private var authStore
    @State private var openedBook: LibraryReaderTarget?
    @State private var currentIndex = 0
    @State private var didRestorePosition = false
    @State private var showingNavigator = false
    @State private var showingSubmitConfirmation = false
    @State private var showingResetConfirmation = false
    @State private var revealedAnswerQuestionIDs: Set<String> = []
    @State private var copiedFullExam = false
    @State private var copyFeedbackToken = UUID()
    @State private var exportDocument: ExamActionFileDocument?
    @State private var exportContentType: UTType = .sparkyMarkdown
    @State private var exportFilename = ""
    @State private var isPresentingExporter = false
    @State private var isPreparingPDF = false
    @State private var exportErrorMessage: String?

    private static let websiteBaseURL = URL(string: "https://electrics.pages.dev/")!

    private var questions: [ExamQuestion] { test.questions }
    private var progress: ExamVariantProgress {
        progressStore.progress(examID: exam.id, testID: test.id)
    }
    private var question: ExamQuestion? {
        questions.indices.contains(currentIndex) ? questions[currentIndex] : nil
    }
    private var score: ExamScore {
        progressStore.score(for: test, in: exam)
    }

    /// The first of the account's library books that covers the question, and where.
    /// Only the admin account has library books, so this is nil for everyone else.
    private func bookLink(for question: ExamQuestion) -> (reference: BookReference, target: LibraryReaderTarget)? {
        for material in authStore.user?.materials ?? [] {
            guard let reference = contentStore.bookReference(materialID: material.id, questionID: question.id),
                  let target = LibraryReaderTarget(material: material, reference: reference)
            else { continue }
            return (reference, target)
        }
        return nil
    }
    private var canReset: Bool {
        progress.submitted ||
            !progress.answers.isEmpty ||
            !progress.flaggedQuestions.isEmpty ||
            progress.currentQuestion != 0
    }

    var body: some View {
        ZStack {
            SparkyBackdrop()

            if let question {
                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(spacing: 16) {
                            Color.clear.frame(height: 1).id("question-top")
                            if progress.submitted {
                                resultBanner
                            }
                            questionHeader(question)
                            let bookLink = bookLink(for: question)
                            QuestionCard(
                                question: question,
                                selectedAnswer: progress.answers[question.number],
                                submitted: progress.submitted,
                                answerRevealed: revealedAnswerQuestionIDs.contains(question.id),
                                bookReference: bookLink?.reference,
                                onOpenBook: {
                                    Haptics.selection()
                                    openedBook = bookLink?.target
                                },
                                onToggleAnswer: {
                                    if revealedAnswerQuestionIDs.contains(question.id) {
                                        revealedAnswerQuestionIDs.remove(question.id)
                                    } else {
                                        revealedAnswerQuestionIDs.insert(question.id)
                                    }
                                    Haptics.selection()
                                },
                                onSelect: { choice in
                                    progressStore.answer(
                                        choice,
                                        for: question.number,
                                        examID: exam.id,
                                        testID: test.id
                                    )
                                    Haptics.selection()
                                }
                            )
                        }
                        .padding(.horizontal, SparkyLayout.pageInset)
                        .padding(.bottom, 110)
                    }
                    .scrollIndicators(.hidden)
                    .onChange(of: currentIndex) { _, _ in
                        withAnimation(.easeOut(duration: 0.18)) {
                            proxy.scrollTo("question-top", anchor: .top)
                        }
                    }
                }
            } else {
                ContentUnavailableCard(
                    title: "No questions",
                    message: "This test does not contain any questions.",
                    symbol: "questionmark.folder"
                )
            }
        }
        .navigationTitle(test.title)
        .navigationBarTitleDisplayMode(.inline)
        .sparkyTabBarHidden()
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Button {
                    showingNavigator = true
                } label: {
                    Image(systemName: "square.grid.3x3")
                }
                .accessibilityLabel("Question navigator")

                if let question, !progress.submitted {
                    Button {
                        _ = progressStore.toggleFlag(
                            question.number,
                            examID: exam.id,
                            testID: test.id
                        )
                        Haptics.selection()
                    } label: {
                        Image(systemName: progress.flaggedQuestions.contains(question.number) ? "flag.fill" : "flag")
                    }
                    .tint(progress.flaggedQuestions.contains(question.number) ? Color.sparkyWarning : nil)
                    .accessibilityLabel(progress.flaggedQuestions.contains(question.number) ? "Remove flag" : "Flag question")
                }

                ExamActionsMenu(
                    copied: copiedFullExam,
                    isPreparingPDF: isPreparingPDF,
                    canReset: canReset,
                    onCopy: copyFullExam,
                    onExportMarkdown: prepareMarkdownExport,
                    onExportPDF: preparePDFExport,
                    onReset: { showingResetConfirmation = true }
                )
            }
        }
        .safeAreaInset(edge: .bottom) { examControls }
        .fullScreenCover(item: $openedBook) { target in
            LibraryReaderSheet(target: target)
        }
        .sheet(isPresented: $showingNavigator) {
            QuestionNavigatorSheet(
                exam: exam,
                test: test,
                progressStore: progressStore,
                currentIndex: $currentIndex
            )
            .presentationDetents([.medium, .large])
        }
        .fileExporter(
            isPresented: $isPresentingExporter,
            document: exportDocument,
            contentType: exportContentType,
            defaultFilename: exportFilename
        ) { result in
            handleExportCompletion(result)
        }
        .alert(
            "Couldn’t export exam",
            isPresented: Binding(
                get: { exportErrorMessage != nil },
                set: { isPresented in
                    if !isPresented {
                        exportErrorMessage = nil
                    }
                }
            )
        ) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(exportErrorMessage ?? "Please try again.")
        }
        .confirmationDialog(
            "Submit \(test.title)?",
            isPresented: $showingSubmitConfirmation,
            titleVisibility: .visible
        ) {
            Button("Submit exam") { submitExam() }
        } message: {
            Text("Answers cannot be changed after submission unless you reset this test.")
        }
        .confirmationDialog(
            "Reset this attempt?",
            isPresented: $showingResetConfirmation,
            titleVisibility: .visible
        ) {
            Button("Start again", role: .destructive) {
                progressStore.reset(examID: exam.id, testID: test.id)
                revealedAnswerQuestionIDs.removeAll()
                currentIndex = 0
                UIAccessibility.post(notification: .announcement, argument: "Test reset")
            }
        } message: {
            Text("All answers, flags and the result for this test will be removed from this device.")
        }
        .onAppear { restorePosition() }
        .onChange(of: currentIndex) { _, newValue in
            progressStore.setCurrentQuestion(newValue, examID: exam.id, testID: test.id)
        }
    }

    private func questionHeader(_ question: ExamQuestion) -> some View {
        VStack(alignment: .leading, spacing: 11) {
            HStack {
                SparkyEyebrow(text: sectionTitle(for: question))
                Spacer()
                Text("\(currentIndex + 1) / \(questions.count)")
                    .font(.sparky(.caption, weight: .bold).monospacedDigit())
                    .foregroundStyle(Color.sparkyMuted)
            }
            SparkyProgressTrack(value: (Double(currentIndex + 1)) / (Double(max(questions.count, 1))))
            HStack {
                Label("\(progress.answers.count) answered", systemImage: "checkmark.circle")
                Spacer()
                if !progress.flaggedQuestions.isEmpty {
                    Label("\(progress.flaggedQuestions.count) flagged", systemImage: "flag")
                }
            }
            .font(.sparky(.caption, weight: .semibold))
            .foregroundStyle(Color.sparkyMuted)
        }
        .sparkyCard(padding: 14)
    }

    private var resultBanner: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 14) {
                ZStack {
                    Circle()
                        .fill((score.passed ? Color.sparkySuccess : Color.sparkyDanger).opacity(0.14))
                    Image(systemName: score.passed ? "checkmark" : "arrow.counterclockwise")
                        .font(.title2.bold())
                        .foregroundStyle(score.passed ? Color.sparkySuccess : Color.sparkyDanger)
                }
                .frame(width: 54, height: 54)

                VStack(alignment: .leading, spacing: 3) {
                    SparkyEyebrow(text: score.passed ? "Pass" : "Keep practising")
                    Text("\(score.correct) of \(score.total) correct")
                        .font(.sparky(.title2, weight: .bold).monospacedDigit())
                        .foregroundStyle(Color.sparkyText)
                    Text(exam.scoringBand(for: score.percentage)?.label ?? "Review the feedback below")
                        .font(.sparky(.caption))
                        .foregroundStyle(Color.sparkyMuted)
                }
                Spacer()
                ProgressRing(progress: score.percentage, size: 58, color: score.passed ? .sparkySuccess : .sparkyDanger)
            }

            HStack {
                Button("Question grid") { showingNavigator = true }
                    .buttonStyle(SparkySecondaryButtonStyle())
                Spacer()
                Button("Try again") { showingResetConfirmation = true }
                    .buttonStyle(SparkySecondaryButtonStyle())
            }
        }
        .sparkyCard(padding: 16)
    }

    private func sectionTitle(for question: ExamQuestion) -> String {
        test.sections.first(where: { section in
            section.questions.contains(where: { $0.number == question.number })
        })?.title ?? exam.title
    }

    private var examControls: some View {
        HStack(spacing: 11) {
            Button {
                currentIndex = max(0, currentIndex - 1)
                Haptics.selection()
            } label: {
                Image(systemName: "chevron.left")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(currentIndex == 0 ? Color.sparkyFaint : Color.sparkyText)
                    .frame(width: 52, height: 52)
                    .background(Color.sparkySurface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .contentShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .buttonStyle(SparkyPressStyle())
            .disabled(currentIndex == 0)
            .accessibilityLabel("Previous question")

            if progress.submitted {
                Button {
                    if currentIndex < questions.count - 1 {
                        currentIndex += 1
                    } else {
                        dismiss()
                    }
                } label: {
                    Label(currentIndex < questions.count - 1 ? "Next question" : "Done", systemImage: "chevron.right")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(SparkyPrimaryButtonStyle())
            } else if score.unanswered == 0 && !questions.isEmpty {
                Button {
                    showingSubmitConfirmation = true
                } label: {
                    Label("Submit exam", systemImage: "checkmark.seal")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(SparkyPrimaryButtonStyle())
            } else if currentIndex < questions.count - 1 {
                Button {
                    currentIndex += 1
                    Haptics.selection()
                } label: {
                    HStack {
                        Text("Next question")
                        Spacer()
                        Image(systemName: "chevron.right")
                    }
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(SparkyPrimaryButtonStyle())
            } else if let nextUnansweredIndex = questions.firstIndex(where: {
                progress.answers[$0.number] == nil
            }), nextUnansweredIndex != currentIndex {
                Button {
                    currentIndex = nextUnansweredIndex
                    Haptics.selection()
                } label: {
                    Label("Next unanswered", systemImage: "chevron.right")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(SparkyPrimaryButtonStyle())
            } else {
                Button {} label: {
                    Label("Answer to finish", systemImage: "checkmark.circle")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(SparkyPrimaryButtonStyle())
                .disabled(true)
            }
        }
        .padding(.horizontal, SparkyLayout.pageInset)
        .padding(.top, 22)
        .padding(.bottom, 8)
        .background {
            // Fades the content out under the controls instead of a hard bar edge (as in Rota).
            LinearGradient(
                stops: [
                    .init(color: Color.sparkyBackground.opacity(0), location: 0),
                    .init(color: Color.sparkyBackground, location: 0.3),
                    .init(color: Color.sparkyBackground, location: 1),
                ],
                startPoint: .top,
                endPoint: .bottom
            )
            .ignoresSafeArea(edges: .bottom)
        }
    }

    private func restorePosition() {
        guard !didRestorePosition else { return }
        didRestorePosition = true
        currentIndex = min(max(progress.currentQuestion, 0), max(questions.count - 1, 0))
    }

    private func submitExam() {
        guard !questions.isEmpty, score.unanswered == 0 else { return }
        progressStore.submit(examID: exam.id, testID: test.id)
        Haptics.success()
        currentIndex = 0
    }

    private func copyFullExam() {
        UIPasteboard.general.string = ExamExport.fullExamClipboardText(test: test)
        Haptics.success()
        UIAccessibility.post(notification: .announcement, argument: "Full exam copied")

        copiedFullExam = true
        let token = UUID()
        copyFeedbackToken = token
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(1.4))
            guard copyFeedbackToken == token else { return }
            copiedFullExam = false
        }
    }

    private func prepareMarkdownExport() {
        let markdown = ExamExport.markdownText(test: test, baseURL: Self.websiteBaseURL)
        Task { @MainActor in
            await Task.yield()
            presentExporter(
                data: Data(markdown.utf8),
                type: .sparkyMarkdown,
                filename: ExamExport.filename(
                    examID: exam.id,
                    testNumber: test.index + 1,
                    extension: .markdown
                )
            )
        }
    }

    private func preparePDFExport() {
        guard !isPreparingPDF else { return }
        isPreparingPDF = true

        // Rendering and image loading take only value types and run off the
        // main actor so the UI stays responsive for large exams.
        let test = test
        let baseURL = Self.websiteBaseURL
        Task { @MainActor in
            let data = await Task.detached(priority: .userInitiated) {
                ExamExport.pdfData(
                    test: test,
                    imageData: ExamImageResource.data(for: test),
                    baseURL: baseURL
                )
            }.value

            isPreparingPDF = false
            guard !data.isEmpty else {
                exportErrorMessage = "The PDF could not be created. Please try again."
                return
            }

            await Task.yield()
            presentExporter(
                data: data,
                type: .pdf,
                filename: ExamExport.filename(
                    examID: exam.id,
                    testNumber: test.index + 1,
                    extension: .pdf
                )
            )
        }
    }

    private func presentExporter(data: Data, type: UTType, filename: String) {
        exportDocument = ExamActionFileDocument(data: data)
        exportContentType = type
        exportFilename = filename
        isPresentingExporter = true
    }

    private func handleExportCompletion(_ result: Result<URL, Error>) {
        switch result {
        case .success:
            Haptics.success()
        case .failure(let error):
            guard !isCancellation(error) else { return }
            exportErrorMessage = error.localizedDescription
        }
    }

    private func isCancellation(_ error: Error) -> Bool {
        if error is CancellationError {
            return true
        }

        let cocoaError = error as NSError
        return cocoaError.domain == NSCocoaErrorDomain
            && cocoaError.code == NSUserCancelledError
    }
}

private struct QuestionCard: View {
    let question: ExamQuestion
    let selectedAnswer: ExamChoice?
    let submitted: Bool
    let answerRevealed: Bool
    /// Where the admin's library book covers this question, when it does.
    var bookReference: BookReference? = nil
    var onOpenBook: () -> Void = {}
    let onToggleAnswer: () -> Void
    let onSelect: (ExamChoice) -> Void

    private var showsAnswer: Bool {
        submitted || answerRevealed
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(alignment: .center, spacing: 8) {
                Text("Q\(question.number)")
                    .font(.sparkyMono(.caption, weight: .bold))
                    .foregroundStyle(Color.sparkyAccentText)
                Spacer()

                if !submitted {
                    Button(action: onToggleAnswer) {
                        Label(
                            answerRevealed ? "Hide answer" : "Show answer",
                            systemImage: answerRevealed ? "eye.slash" : "eye"
                        )
                        .labelStyle(.iconOnly)
                        .font(.sparky(.caption, weight: .semibold))
                    }
                    .buttonStyle(.bordered)
                    .buttonBorderShape(.circle)
                    .controlSize(.small)
                    .tint(Color.sparkyText)
                    .accessibilityIdentifier("exam.question.answer-toggle")
                    .accessibilityHint(
                        answerRevealed
                            ? "Hides the answer preview"
                            : "Reveals the correct answer without submitting the exam"
                    )
                }

                if let bookReference {
                    Button(action: onOpenBook) {
                        Label("Read in the book", systemImage: "book")
                            .labelStyle(.iconOnly)
                            .font(.sparky(.caption, weight: .semibold))
                    }
                    .buttonStyle(.bordered)
                    .buttonBorderShape(.circle)
                    .controlSize(.small)
                    .tint(Color.sparkyText)
                    .accessibilityIdentifier("exam.question.book-link")
                    .accessibilityLabel("Read about this in \(bookReference.label)")
                    .accessibilityHint("Opens the book at that page")
                }

                Menu {
                    Button {
                        UIPasteboard.general.string = clipboardText
                        Haptics.success()
                    } label: {
                        Label("Copy question", systemImage: "doc.on.doc")
                    }
                    ShareLink(item: clipboardText)
                } label: {
                    Image(systemName: "ellipsis")
                        .frame(width: 36, height: 36)
                }
                .accessibilityLabel("Question actions")
            }

            Text(question.prompt)
                .font(.sparky(.title3, weight: .semibold))
                .foregroundStyle(Color.sparkyText)
                .fixedSize(horizontal: false, vertical: true)

            if let imageURLs = question.imageURLs {
                ForEach(imageURLs, id: \.self) { ExamImageView(path: $0) }
            }

            VStack(spacing: 11) {
                ForEach(ExamChoice.allCases) { choice in
                    ExamOptionCard(
                        questionID: question.id,
                        choice: choice,
                        text: question.options[choice],
                        imagePath: question.optionImageURLs?[choice],
                        selected: selectedAnswer == choice,
                        correct: question.answer == choice,
                        submitted: submitted,
                        showsAnswer: showsAnswer,
                        feedback: question.optionFeedback[choice],
                        onSelect: { onSelect(choice) }
                    )
                }
            }

            if showsAnswer, let tables = question.solutionTables, !tables.isEmpty {
                VStack(alignment: .leading, spacing: 12) {
                    SparkyEyebrow(text: "Standards lookup")
                    ForEach(Array(tables.enumerated()), id: \.offset) { _, table in
                        SolutionTableView(table: table)
                    }
                }
            }
        }
        .sparkyCard(padding: 17)
    }

    private var clipboardText: String {
        ExamExport.questionClipboardText(question)
    }
}

private struct ExamOptionCard: View {
    let questionID: String
    let choice: ExamChoice
    let text: String
    let imagePath: String?
    let selected: Bool
    let correct: Bool
    let submitted: Bool
    let showsAnswer: Bool
    let feedback: ExamOptionFeedback
    let onSelect: () -> Void

    @State private var explanationExpanded = false

    private var accent: Color {
        if showsAnswer && correct { return .sparkySuccess }
        if submitted && selected { return .sparkyDanger }
        if selected { return .sparkyText }
        return .clear
    }

    /// Tint for the explanation row; unselected wrong options have no accent of their own.
    private var feedbackTint: Color {
        accent == .clear ? .sparkyMuted : accent
    }

    private var fill: Color {
        if showsAnswer && correct { return .sparkySuccess.opacity(0.11) }
        if submitted && selected { return .sparkyDanger.opacity(0.10) }
        return .sparkySurfaceRaised.opacity(submitted && !selected ? 0.6 : 1)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 11) {
            HStack(alignment: .top, spacing: 8) {
                Button(action: onSelect) {
                    VStack(alignment: .leading, spacing: 11) {
                        HStack(alignment: .top, spacing: 12) {
                            ZStack {
                                Circle()
                                    .fill(selected || (showsAnswer && correct) ? accent : Color.clear)
                                Circle().stroke(accent == .clear ? Color.sparkyFaint : accent, lineWidth: 1.5)
                                Text(choice.rawValue)
                                    .font(.sparkyMono(.caption, weight: .bold))
                                    .foregroundStyle(selected || (showsAnswer && correct) ? Color.sparkyBackground : Color.sparkyText)
                            }
                            .frame(width: 30, height: 30)

                            Text(text)
                                .font(.sparky(.body))
                                .foregroundStyle(Color.sparkyText)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .multilineTextAlignment(.leading)

                            if showsAnswer && correct {
                                Image(systemName: "checkmark.circle.fill")
                                    .foregroundStyle(Color.sparkySuccess)
                            } else if submitted && selected {
                                Image(systemName: "xmark.circle.fill")
                                    .foregroundStyle(Color.sparkyDanger)
                            }
                        }

                        if let imagePath {
                            ExamImageView(path: imagePath, maxHeight: 180)
                        }
                    }
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .topLeading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .disabled(submitted)
                .accessibilityLabel("Option \(choice.rawValue), \(text)")
                .accessibilityValue(accessibilityValue)
                .accessibilityAddTraits(selected ? .isSelected : [])

                if showsAnswer && !correct {
                    Button {
                        explanationExpanded.toggle()
                        Haptics.selection()
                    } label: {
                        HStack(spacing: 4) {
                            Text("Why?")
                            Image(systemName: explanationExpanded ? "chevron.up" : "chevron.down")
                        }
                        .font(.sparky(.caption, weight: .semibold))
                        .foregroundStyle(Color.sparkyMuted)
                        .fixedSize()
                        .padding(.horizontal, 4)
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("\(explanationExpanded ? "Hide" : "Show") why option \(choice.rawValue) is wrong")
                    .accessibilityValue(explanationExpanded ? "Expanded" : "Collapsed")
                    .accessibilityHint("Does not change your answer")
                    .accessibilityIdentifier("exam.option.\(choice.rawValue).explanation-toggle")
                }
            }

            if showsAnswer && (correct || explanationExpanded) {
                Divider().overlay(feedbackTint.opacity(0.45))
                HStack(alignment: .top, spacing: 9) {
                    Image(systemName: correct ? "checkmark.circle" : "info.circle")
                        .foregroundStyle(feedbackTint)
                    Text(feedback.text)
                        .font(.sparky(.subheadline))
                        .foregroundStyle(Color.sparkyMuted)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .multilineTextAlignment(.leading)
                        .accessibilityIdentifier("exam.option.\(choice.rawValue).explanation")
                }
            }
        }
        .padding(14)
        .background(fill)
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .stroke(accent, lineWidth: selected || (showsAnswer && correct) ? 1.6 : 1)
        }
        .onChange(of: showsAnswer) { _, isShowing in
            if !isShowing { explanationExpanded = false }
        }
        .onChange(of: questionID) { _, _ in
            explanationExpanded = false
        }
    }

    private var accessibilityValue: String {
        if showsAnswer && correct { return selected ? "Selected, correct answer" : "Correct answer" }
        if submitted && selected { return "Selected, incorrect" }
        if showsAnswer && selected { return "Selected, not the correct answer" }
        if showsAnswer { return "Not the correct answer" }
        return selected ? "Selected" : "Not selected"
    }
}

private struct SolutionTableView: View {
    let table: ExamSolutionTable

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(table.title)
                .font(.sparky(.subheadline, weight: .bold))
                .foregroundStyle(Color.sparkyText)

            ScrollView(.horizontal) {
                Grid(alignment: .leading, horizontalSpacing: 0, verticalSpacing: 0) {
                    GridRow {
                        ForEach(Array(table.columns.enumerated()), id: \.offset) { _, column in
                            Text(column)
                                .font(.sparky(.caption, weight: .bold))
                                .foregroundStyle(Color.sparkyText)
                                .frame(minWidth: 130, alignment: .leading)
                                .padding(9)
                                .background(Color.sparkyAccentSoft)
                        }
                    }
                    ForEach(Array(table.rows.enumerated()), id: \.offset) { _, row in
                        GridRow {
                            ForEach(Array(row.enumerated()), id: \.offset) { _, value in
                                Text(value)
                                    .font(.sparkyMono(.caption))
                                    .foregroundStyle(Color.sparkyMuted)
                                    .frame(minWidth: 130, alignment: .leading)
                                    .padding(9)
                                    .background(Color.sparkySurfaceRaised.opacity(0.55))
                            }
                        }
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
            .scrollIndicators(.hidden)

            if let note = table.note {
                Text(note)
                    .font(.sparky(.caption2))
                    .foregroundStyle(Color.sparkyMuted)
            }

            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(table.source.publication)
                        .font(.sparky(.caption, weight: .semibold))
                    Text(table.source.locator)
                        .font(.sparky(.caption2))
                }
                .foregroundStyle(Color.sparkyMuted)
                Spacer()
                if let url = table.source.url {
                    Link(destination: url) {
                        Image(systemName: "arrow.up.right.square")
                    }
                    .accessibilityLabel("Open source")
                }
            }
        }
        .padding(13)
        .background(Color.sparkySurfaceRaised.opacity(0.65))
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

private enum NavigatorFilter: String, CaseIterable, Identifiable {
    case all = "All"
    case unanswered = "Unanswered"
    case flagged = "Flagged"
    case wrong = "Wrong"

    var id: String { rawValue }
}

private struct QuestionNavigatorSheet: View {
    let exam: Exam
    let test: ExamTest
    let progressStore: ProgressStore
    @Binding var currentIndex: Int

    @Environment(\.dismiss) private var dismiss
    @State private var filter = NavigatorFilter.all

    private var progress: ExamVariantProgress {
        progressStore.progress(examID: exam.id, testID: test.id)
    }

    private var filteredQuestions: [(offset: Int, element: ExamQuestion)] {
        Array(test.questions.enumerated()).filter { _, question in
            switch filter {
            case .all: true
            case .unanswered: progress.answers[question.number] == nil
            case .flagged: progress.flaggedQuestions.contains(question.number)
            case .wrong:
                progress.submitted
                    && progress.answers[question.number] != nil
                    && progress.answers[question.number] != question.answer
            }
        }
    }

    var body: some View {
        NavigationStack {
            ZStack {
                SparkyBackdrop()
                ScrollView {
                    VStack(spacing: 16) {
                        Picker("Filter", selection: $filter) {
                            ForEach(NavigatorFilter.allCases) { Text($0.rawValue).tag($0) }
                        }
                        .pickerStyle(.segmented)
                        .padding(.horizontal)

                        if filteredQuestions.isEmpty {
                            ContentUnavailableView(
                                "Nothing here",
                                systemImage: "checkmark.circle",
                                description: Text("Choose another filter.")
                            )
                            .padding(.top, 40)
                        } else {
                            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 9), count: 5), spacing: 9) {
                                ForEach(filteredQuestions, id: \.element.number) { index, question in
                                    Button {
                                        currentIndex = index
                                        dismiss()
                                    } label: {
                                        ZStack(alignment: .topTrailing) {
                                            Text("\(question.number)")
                                                .font(.sparky(.subheadline, weight: .bold).monospacedDigit())
                                                .frame(maxWidth: .infinity, minHeight: 48)
                                                .foregroundStyle(numberColor(question))
                                                .background(numberBackground(question))
                                                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                                                .overlay {
                                                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                                                        .stroke(numberColor(question).opacity(0.35), lineWidth: 1)
                                                }
                                            if progress.flaggedQuestions.contains(question.number) {
                                                Image(systemName: "flag.fill")
                                                    .font(.system(size: 8))
                                                    .foregroundStyle(Color.sparkyWarning)
                                                    .padding(5)
                                            }
                                        }
                                    }
                                    .buttonStyle(.plain)
                                    .accessibilityLabel("Question \(question.number), \(statusText(question))")
                                }
                            }
                            .padding(.horizontal)
                        }
                    }
                    .padding(.vertical)
                }
            }
            .navigationTitle("Questions")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
    }

    private func numberColor(_ question: ExamQuestion) -> Color {
        if progress.submitted {
            return progress.answers[question.number] == question.answer ? .sparkySuccess : .sparkyDanger
        }
        if progress.answers[question.number] != nil { return .sparkyText }
        return .sparkyMuted
    }

    private func numberBackground(_ question: ExamQuestion) -> Color {
        if progress.submitted {
            return (progress.answers[question.number] == question.answer ? Color.sparkySuccess : Color.sparkyDanger).opacity(0.12)
        }
        return progress.answers[question.number] != nil ? .sparkyAccentSoft : .sparkySurface
    }

    private func statusText(_ question: ExamQuestion) -> String {
        if progress.submitted {
            if progress.answers[question.number] == nil {
                return "unanswered"
            }
            return progress.answers[question.number] == question.answer ? "correct" : "incorrect"
        }
        return progress.answers[question.number] == nil ? "unanswered" : "answered"
    }
}
