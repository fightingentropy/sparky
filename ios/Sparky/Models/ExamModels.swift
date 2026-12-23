import Foundation

enum ExamChoice: String, Codable, CaseIterable, Hashable, Identifiable, Sendable {
    case a = "A"
    case b = "B"
    case c = "C"
    case d = "D"

    var id: String { rawValue }
}

struct ExamOptions: Codable, Hashable, Sendable {
    let a: String
    let b: String
    let c: String
    let d: String

    subscript(choice: ExamChoice) -> String {
        switch choice {
        case .a: a
        case .b: b
        case .c: c
        case .d: d
        }
    }

    var ordered: [(choice: ExamChoice, text: String)] {
        ExamChoice.allCases.map { ($0, self[$0]) }
    }

    private enum CodingKeys: String, CodingKey {
        case a = "A"
        case b = "B"
        case c = "C"
        case d = "D"
    }
}

struct ExamOptionImages: Codable, Hashable, Sendable {
    let a: String?
    let b: String?
    let c: String?
    let d: String?

    subscript(choice: ExamChoice) -> String? {
        switch choice {
        case .a: a
        case .b: b
        case .c: c
        case .d: d
        }
    }

    private enum CodingKeys: String, CodingKey {
        case a = "A"
        case b = "B"
        case c = "C"
        case d = "D"
    }
}

enum ExamOptionFeedbackKind: String, Codable, CaseIterable, Hashable, Sendable {
    case correct
    case reviewed
    case derived
    case fallback
}

struct ExamOptionFeedback: Codable, Hashable, Sendable {
    let text: String
    let kind: ExamOptionFeedbackKind
}

struct ExamOptionFeedbackMap: Codable, Hashable, Sendable {
    let a: ExamOptionFeedback
    let b: ExamOptionFeedback
    let c: ExamOptionFeedback
    let d: ExamOptionFeedback

    subscript(choice: ExamChoice) -> ExamOptionFeedback {
        switch choice {
        case .a: a
        case .b: b
        case .c: c
        case .d: d
        }
    }

    var ordered: [(choice: ExamChoice, feedback: ExamOptionFeedback)] {
        ExamChoice.allCases.map { ($0, self[$0]) }
    }

    private enum CodingKeys: String, CodingKey {
        case a = "A"
        case b = "B"
        case c = "C"
        case d = "D"
    }
}

struct ExamQuestion: Codable, Hashable, Identifiable, Sendable {
    let id: String
    let number: Int
    let prompt: String
    let imageURLs: [String]?
    let options: ExamOptions
    let optionImageURLs: ExamOptionImages?
    let answer: ExamChoice
    let explanation: String
    let preserveChoices: Bool?
    let optionFeedback: ExamOptionFeedbackMap
    var sourceIDs: [String]? = nil

    private enum CodingKeys: String, CodingKey {
        case id
        case number
        case prompt
        case imageURLs = "imageUrls"
        case options
        case optionImageURLs = "optionImageUrls"
        case answer
        case explanation
        case preserveChoices
        case optionFeedback
        case sourceIDs = "sourceIds"
    }
}

struct ExamTestSection: Codable, Hashable, Identifiable, Sendable {
    let id: String
    let title: String
    let sourceVariantID: String
    let questions: [ExamQuestion]

    private enum CodingKeys: String, CodingKey {
        case id
        case title
        case sourceVariantID = "sourceVariantId"
        case questions
    }
}

struct ExamTest: Codable, Hashable, Identifiable, Sendable {
    let id: String
    let index: Int
    let title: String
    let questionCount: Int
    let sections: [ExamTestSection]

    var questions: [ExamQuestion] {
        sections.flatMap(\.questions)
    }
}

struct ScoringBand: Codable, Hashable, Sendable {
    let threshold: Double
    let label: String
}

struct Exam: Codable, Hashable, Identifiable, Sendable {
    let id: String
    let title: String
    let subtitle: String
    let description: String
    let format: String
    let passPercent: Double
    let scoring: [ScoringBand]
    let priorities: [String]
    var contentSources: [ContentSource]? = nil
    let tests: [ExamTest]

    func test(id: String) -> ExamTest? {
        tests.first { $0.id == id }
    }

    func scoringBand(for percentage: Double) -> ScoringBand? {
        scoring
            .sorted { $0.threshold > $1.threshold }
            .first { percentage >= $0.threshold }
    }
}
