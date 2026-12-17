import SwiftUI

/// Lista de la plantilla cacheada (blancos + negros) para elegir un jugador.
/// Se usa para marcador, asistencia, parada y MVP — siempre la misma lista.
struct PlayerPickerView: View {
    let title: String
    let players: [TeamPlayer]
    let showSkip: Bool
    let onSkip: (() -> Void)?
    /// En un gol: el equipo que ha marcado va primero; el otro debajo por si alguien se cambió.
    var firstTeam: String? = nil
    let onPick: (TeamPlayer) -> Void

    private var order: [String] { firstTeam == "black" ? ["black", "white"] : ["white", "black"] }

    private func label(_ color: String) -> String {
        let name = color == "white" ? "Blancos" : "Negros"
        return firstTeam != nil && color != firstTeam ? "\(name) · si se cambió" : name
    }

    var body: some View {
        List {
            if showSkip, let onSkip {
                Button(action: onSkip) {
                    Text("Sin asistencia").bold()
                }
                .tint(.gray)
            }
            ForEach(order, id: \.self) { color in
                Section(label(color)) {
                    ForEach(players.filter { $0.color == color }) { player in
                        Button(action: { onPick(player) }) {
                            Text(player.name)
                        }
                    }
                }
            }
        }
        .navigationTitle(title)
    }
}
