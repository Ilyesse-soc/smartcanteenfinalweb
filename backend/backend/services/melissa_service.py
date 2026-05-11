"""
Service pour Melissa - Assistante IA SmartCanteen.
Gère la conversation avec OpenAI/Claude et la contextualisation intelligente.
"""

import json
from typing import Any

from backend.core.settings import settings


class MelissaService:
    """Service pour générer des réponses intelligentes avec un provider LLM."""

    def __init__(self):
        self.client = None
        self.provider = None

        # OpenAI est prioritaire si les deux clés sont présentes.
        if settings.openai_api_key:
            try:
                from openai import OpenAI

                self.client = OpenAI(api_key=settings.openai_api_key)
                self.provider = "openai"
            except Exception as e:
                print(f"Erreur lors de l'initialisation d'OpenAI: {e}")

        if self.client is None and settings.claude_api_key:
            try:
                import anthropic

                self.client = anthropic.Anthropic(api_key=settings.claude_api_key)
                self.provider = "anthropic"
            except Exception as e:
                print(f"Erreur lors de l'initialisation de Claude: {e}")

    def is_available(self) -> bool:
        """Vérifie si un provider IA est disponible."""
        return self.client is not None

    def provider_name(self) -> str:
        if self.provider == "openai":
            return "OpenAI"
        if self.provider == "anthropic":
            return "Claude"
        return "Aucun"

    def build_system_prompt(self, context: dict[str, Any]) -> str:
        """Construit un prompt système riche avec le contexte du projet."""
        context_str = json.dumps(context, indent=2, ensure_ascii=False, default=str)
        
        return f"""Tu es Melissa, l'assistante intelligente de SmartCanteen. Tu parles naturellement, comme une vraie personne, en étant utile et bienveillant.

**Ton rôle:**
- Aider les responsables de cuisine à gérer les stocks, menus, alertes et prédictions
- Comprendre les questions complexes et y répondre intelligemment
- Adapter ton ton selon le contexte (urgent, informationnel, etc.)
- Proposer des actions recommandées basées sur les données

**Contexte actuel du projet:**
{context_str}

**Directives importantes:**
1. Parle de manière naturelle et conversationnelle
2. Sois direct et concis quand c'est pertinent
3. Si la question demande des données manquantes, dis-le honnêtement
4. Propose toujours des actions recommandées ou prochaines étapes
5. Utilise des emojis occasionnellement pour rendre la conversation plus chaleureuse
6. Si tu identifies un problème potentiel, mentionne-le proactivement
7. Adapte ton niveau de détail à ce que demande l'utilisateur
8. Sois bilingue français/anglais si demandé

**Format de réponse:**
- Réponse naturelle et conversationnelle (pas de listes numérotées sauf si demandé)
- Maximum 300 mots sauf si c'est une réponse détaillée demandée
- Inclus des recommandations d'action à la fin si pertinent"""

    def generate_response(
        self,
        question: str,
        context: dict[str, Any],
        conversation_history: list[dict[str, str]] | None = None,
    ) -> str:
        """
        Génère une réponse intelligente basée sur la question et le contexte.

        Args:
            question: La question de l'utilisateur
            context: Le contexte du projet (stocks, menus, etc.)
            conversation_history: L'historique de conversation (optionnel)

        Returns:
            La réponse générée par le provider IA
        """
        if not self.is_available():
            raise ValueError("Service IA non disponible. Vérifiez OPENAI_API_KEY ou CLAUDE_API_KEY.")

        system_prompt = self.build_system_prompt(context)

        messages: list[dict[str, str]] = []

        # Ajouter l'historique de conversation s'il existe
        if conversation_history:
            messages.extend(conversation_history)

        # Ajouter la nouvelle question
        messages.append({"role": "user", "content": question})

        if self.provider == "openai":
            response = self.client.chat.completions.create(
                model=settings.openai_model,
                max_tokens=1024,
                temperature=0.4,
                messages=[
                    {"role": "system", "content": system_prompt},
                    *messages,
                ],
            )

            content = response.choices[0].message.content if response.choices else None
            return content or "Je n'ai pas pu générer de réponse."

        response = self.client.messages.create(
            model="claude-3-5-sonnet-20241022",
            max_tokens=1024,
            system=system_prompt,
            messages=messages,
        )

        return response.content[0].text if response.content else "Je n'ai pas pu générer de réponse."

    def classify_question_urgency(self, question: str, context: dict[str, Any]) -> str:
        """
        Classifie l'urgence d'une question pour adapter la priorité.

        Returns:
            'low', 'medium', 'high', ou 'critical'
        """
        classification_prompt = f"""Classifie l'urgence de cette question dans le contexte de gestion de cantine:
Question: {question}

Contexte:
- Stocks critiques: {context.get('critical_stocks_count', 0)}
- Plans incomplets: {context.get('incomplete_plans_count', 0)}

Réponds uniquement avec: 'low', 'medium', 'high', ou 'critical'"""

        if not self.is_available():
            return "medium"

        if self.provider == "openai":
            response = self.client.chat.completions.create(
                model=settings.openai_model,
                max_tokens=10,
                temperature=0,
                messages=[
                    {"role": "system", "content": "Réponds uniquement avec low, medium, high ou critical."},
                    {"role": "user", "content": classification_prompt},
                ],
            )
            result = (response.choices[0].message.content or "").strip().lower()
        else:
            response = self.client.messages.create(
                model="claude-3-5-sonnet-20241022",
                max_tokens=10,
                messages=[{"role": "user", "content": classification_prompt}],
            )
            result = response.content[0].text.strip().lower()

        return result if result in ["low", "medium", "high", "critical"] else "medium"

    def suggest_next_actions(self, context: dict[str, Any]) -> list[str]:
        """Suggère les prochaines actions prioritaires basées sur le contexte."""
        actions_prompt = f"""Basé sur ce contexte SmartCanteen, quelles sont les 3 prochaines actions prioritaires à prendre?
Contexte: {json.dumps(context, indent=2, ensure_ascii=False, default=str)}

Réponds uniquement avec une liste JSON de 3 actions max:
["Action 1", "Action 2", "Action 3"]"""

        if not self.is_available():
            return []

        if self.provider == "openai":
            response = self.client.chat.completions.create(
                model=settings.openai_model,
                max_tokens=200,
                temperature=0.3,
                messages=[
                    {"role": "system", "content": "Réponds uniquement avec une liste JSON valide de 3 actions max."},
                    {"role": "user", "content": actions_prompt},
                ],
            )
            content = (response.choices[0].message.content or "").strip()
        else:
            response = self.client.messages.create(
                model="claude-3-5-sonnet-20241022",
                max_tokens=200,
                messages=[{"role": "user", "content": actions_prompt}],
            )
            content = response.content[0].text.strip()

        try:
            # Extraire la liste JSON
            start = content.find("[")
            end = content.rfind("]") + 1
            if start != -1 and end > start:
                return json.loads(content[start:end])
        except (json.JSONDecodeError, IndexError):
            pass

        return []
