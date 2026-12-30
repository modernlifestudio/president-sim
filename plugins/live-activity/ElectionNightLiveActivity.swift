import ActivityKit
import SwiftUI
import WidgetKit

private let navy = Color(red: 0.043, green: 0.102, blue: 0.200)
private let gold = Color(red: 0.831, green: 0.686, blue: 0.216)
private let usGreen = Color(red: 0.180, green: 0.620, blue: 0.380)
private let themRed = Color(red: 0.820, green: 0.250, blue: 0.250)

private struct ResultBar: View {
  let state: ElectionNightAttributes.ContentState

  var body: some View {
    GeometryReader { geo in
      HStack(spacing: 0) {
        Rectangle().fill(usGreen).frame(width: geo.size.width * CGFloat(state.leftShare))
        Spacer(minLength: 0)
        Rectangle().fill(themRed).frame(width: geo.size.width * CGFloat(state.rightShare))
      }
      .background(Color.white.opacity(0.15))
    }
    .frame(height: 6)
    .clipShape(Capsule())
  }
}

private struct ScoreColumn: View {
  let label: String
  let value: Int
  let color: Color
  let alignment: HorizontalAlignment

  var body: some View {
    VStack(alignment: alignment, spacing: 2) {
      Text(label)
        .font(.caption2)
        .foregroundColor(.white.opacity(0.75))
        .lineLimit(1)
      Text(String(value))
        .font(.system(size: 28, weight: .heavy, design: .serif))
        .foregroundColor(color)
    }
  }
}

struct ElectionNightLockScreenView: View {
  let state: ElectionNightAttributes.ContentState

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(state.title.uppercased())
        .font(.caption)
        .fontWeight(.bold)
        .foregroundColor(gold)
      HStack(alignment: .bottom) {
        ScoreColumn(label: state.leftLabel, value: state.leftValue, color: usGreen, alignment: .leading)
        Spacer()
        ScoreColumn(label: state.rightLabel, value: state.rightValue, color: themRed, alignment: .trailing)
      }
      ResultBar(state: state)
      Text(state.status)
        .font(.footnote)
        .foregroundColor(.white)
        .lineLimit(1)
    }
    .padding(14)
    .activityBackgroundTint(navy)
    .activitySystemActionForegroundColor(.white)
  }
}

struct ElectionNightLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: ElectionNightAttributes.self) { context in
      ElectionNightLockScreenView(state: context.state)
        .widgetURL(URL(string: "com.modernlifestudio.presidentsim://play"))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          ScoreColumn(label: context.state.leftLabel, value: context.state.leftValue, color: usGreen, alignment: .leading)
        }
        DynamicIslandExpandedRegion(.trailing) {
          ScoreColumn(label: context.state.rightLabel, value: context.state.rightValue, color: themRed, alignment: .trailing)
        }
        DynamicIslandExpandedRegion(.center) {
          Text(context.state.title)
            .font(.caption2)
            .foregroundColor(gold)
            .lineLimit(1)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(spacing: 4) {
            ResultBar(state: context.state)
            Text(context.state.status)
              .font(.caption)
              .lineLimit(1)
          }
        }
      } compactLeading: {
        Text(String(context.state.leftValue))
          .fontWeight(.bold)
          .foregroundColor(usGreen)
      } compactTrailing: {
        Text(String(context.state.rightValue))
          .fontWeight(.bold)
          .foregroundColor(themRed)
      } minimal: {
        Text(String(context.state.leftValue))
          .fontWeight(.bold)
          .foregroundColor(usGreen)
      }
      .widgetURL(URL(string: "com.modernlifestudio.presidentsim://play"))
      .keylineTint(gold)
    }
  }
}
