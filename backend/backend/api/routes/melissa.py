"""Routes API pour Melissa, l'assistante IA."""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.core.database import get_db_session
from backend.schemas.melissa import ChatRequest, ChatResponse
from backend.services.melissa_service import MelissaService

router = APIRouter(prefix="/melissa", tags=["melissa"])


def _fallback_response(question: str, context: dict[str, Any]) -> tuple[str, str, list[str]]:
    """Réponse locale de secours quand le provider IA n'est pas disponible."""
    q = (question or "").lower()
    predictions = context.get("predictions", {}) if isinstance(context, dict) else {}
    count = int(predictions.get("count", 0) or 0)
    avg_part = float(predictions.get("avg_participation", 0.0) or 0.0)
    avg_waste = float(predictions.get("avg_waste", 0.0) or 0.0)
    recent = predictions.get("recent", []) if isinstance(predictions, dict) else []

    if any(token in q for token in ["gaspillage", "participation", "prediction", "prédiction"]):
        response = (
            "Je suis en mode secours (provider IA indisponible), mais je peux déjà te donner une synthèse locale. "
            f"Sur {count} prédictions récentes: participation moyenne {avg_part * 100:.1f}% "
            f"et gaspillage moyen {avg_waste * 100:.1f}%."
        )
        actions = [
            "Vérifier les jours avec gaspillage > 20%.",
            "Ajuster les portions des menus les plus exposés.",
            "Réactiver le provider IA (OpenAI ou Claude) pour une analyse plus fine.",
        ]
        return response, "medium", actions

    if any(token in q for token in ["stock", "stocks"]):
        response = (
            "Mode secours actif: je n'ai pas le module stock détaillé dans ce backend IA, "
            "mais je peux exploiter les prédictions disponibles pour estimer la pression de service. "
            f"Tendance actuelle: participation {avg_part * 100:.1f}%, gaspillage {avg_waste * 100:.1f}% sur {count} enregistrements."
        )
        actions = [
            "Vérifier en priorité les ingrédients à forte rotation.",
            "Ajuster les commandes selon la participation moyenne observée.",
            "Connecter la source stock au backend IA pour une réponse plus précise.",
        ]
        return response, "medium", actions

    if any(token in q for token in ["menu", "menus", "semaine"]):
        response = (
            "Mode secours actif: je n'ai pas la table des menus dans ce service, "
            "mais je peux orienter la planification avec les signaux prédictifs. "
            f"Base actuelle: {count} prédictions avec une participation moyenne de {avg_part * 100:.1f}%."
        )
        actions = [
            "Prioriser les menus historiques à faible gaspillage.",
            "Prévoir des portions modulables sur les jours à participation variable.",
            "Relier la source menus pour que je donne la liste des menus prêts en temps réel.",
        ]
        return response, "medium", actions

    if any(token in q for token in ["alerte", "alertes", "urgent", "urgence"]):
        waste_level = "élevé" if avg_waste >= 0.2 else "modéré"
        response = (
            "Mode secours actif. Côté signaux de risque, le niveau de gaspillage moyen est "
            f"{waste_level} ({avg_waste * 100:.1f}%). "
            "Je n'ai pas les alertes opérationnelles détaillées ici, mais je peux donner une priorité d'action."
        )
        actions = [
            "Traiter d'abord les services avec gaspillage prédit > 20%.",
            "Vérifier l'adéquation portions/demande avant production.",
            "Ajouter les alertes dashboard dans ce backend pour un tri auto critique/haute/moyenne.",
        ]
        return response, "high" if avg_waste >= 0.2 else "medium", actions

    if any(token in q for token in ["base", "donnees", "données", "database", "bdd"]):
        latest_date = None
        if isinstance(recent, list) and recent:
            latest_date = recent[0].get("date_service")
        response = (
            "Mode secours actif. Base IA disponible: table de prédictions avec "
            f"{count} lignes récentes, participation moyenne {avg_part * 100:.1f}% et gaspillage moyen {avg_waste * 100:.1f}%"
            f"{f', dernière date: {latest_date}' if latest_date else ''}."
        )
        actions = [
            "Exporter un échantillon des 10 dernières prédictions.",
            "Vérifier la fraîcheur de la date de service.",
            "Brancher les tables métiers (stocks/menus/alertes) pour enrichir les réponses.",
        ]
        return response, "low", actions

    response = (
        "Je suis en mode secours: le service IA est temporairement indisponible, "
        "mais je peux continuer avec un résumé local des données disponibles. "
        f"Actuellement, j'ai {count} prédictions en base."
    )
    actions = [
        "Poser une question orientée prédictions (participation, gaspillage).",
        "Vérifier la configuration OPENAI_API_KEY / CLAUDE_API_KEY pour réactiver les réponses avancées.",
        "Relancer une requête une fois les crédits réapprovisionnés.",
    ]
    return response, "medium", actions


def _build_context(db: Session) -> dict[str, Any]:
    """Construit le contexte enrichi pour Melissa à partir de la base de données."""
    # Utiliser uniquement les modèles réellement disponibles dans ce backend IA.
    from backend.models.prediction import Prediction

    try:
        predictions = db.query(Prediction).order_by(Prediction.created_at.desc()).limit(50).all()

        avg_participation = 0.0
        avg_waste = 0.0
        if predictions:
            avg_participation = sum(p.taux_participation_predit for p in predictions) / len(predictions)
            avg_waste = sum(p.taux_gaspillage_predit for p in predictions) / len(predictions)

        context = {
            "timestamp": "now",
            "predictions": {
                "count": len(predictions),
                "avg_participation": round(avg_participation, 4),
                "avg_waste": round(avg_waste, 4),
                "recent": [
                    {
                        "date_service": str(p.date_service) if p.date_service else None,
                        "secteur": p.secteur,
                        "participation": p.taux_participation_predit,
                        "waste": p.taux_gaspillage_predit,
                    }
                    for p in predictions[:10]
                ],
            },
            # Conservé pour compatibilité avec la logique de priorité Melissa.
            "critical_stocks_count": 0,
            "incomplete_plans_count": 0,
        }
        return context
    except Exception as e:
        # Si la base de données n'est pas disponible, retourner un contexte par défaut
        return {
            "status": "database_unavailable",
            "error": str(e),
            "critical_stocks_count": 0,
            "incomplete_plans_count": 0,
        }


@router.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest, db: Session = Depends(get_db_session)) -> ChatResponse:
    """
    Endpoint principal du chatbot Melissa.

    Accepte une question et retourne une réponse intelligente basée sur le contexte du projet.
    """
    try:
        # Initialiser le service Melissa
        melissa = MelissaService()

        # Construire le contexte enrichi
        context = _build_context(db)

        if not melissa.is_available():
            response_text, urgency, next_actions = _fallback_response(request.question, context)
        else:
            try:
                # Générer la réponse IA
                response_text = melissa.generate_response(
                    question=request.question,
                    context=context,
                    conversation_history=[m.dict() for m in request.conversation_history]
                    if request.conversation_history
                    else None,
                )

                # Classifier l'urgence
                urgency = melissa.classify_question_urgency(request.question, context)

                # Suggérer les prochaines actions si urgence élevée
                next_actions = None
                if urgency in ["high", "critical"]:
                    next_actions = melissa.suggest_next_actions(context)
            except Exception as provider_error:
                # Fallback local si le provider est indisponible (ex: crédits insuffisants)
                response_text, urgency, next_actions = _fallback_response(request.question, context)

        return ChatResponse(
            response=response_text,
            urgency=urgency,
            next_actions=next_actions,
            context_summary=context,
        )

    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        err = str(e) or repr(e)

        # Erreur provider fréquente: compte sans crédits disponibles.
        if "credit balance is too low" in err.lower():
            raise HTTPException(
                status_code=503,
                detail=(
                    "Service IA indisponible: crédits insuffisants chez le provider configuré. "
                    "Ajoutez des crédits dans votre console provider puis réessayez."
                ),
            )

        raise HTTPException(status_code=500, detail=f"Erreur Melissa: {err}")


@router.get("/health")
async def health() -> dict:
    """Vérifier que le service Melissa est disponible."""
    try:
        melissa = MelissaService()
        
        if not melissa.is_available():
            return {
                "status": "degraded",
                "reason": "Provider IA indisponible, mode secours local actif",
                "melissa": "online"
            }

        return {
            "status": "healthy",
            "melissa": "online",
            "provider": melissa.provider_name(),
            "message": "Melissa est prête à répondre!"
        }
    except Exception as e:
        return {
            "status": "error",
            "detail": str(e),
            "melissa": "error"
        }
