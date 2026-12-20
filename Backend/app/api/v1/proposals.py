import logging

from fastapi import APIRouter, HTTPException, status
from starlette.concurrency import run_in_threadpool

from app.agents.lead_pipeline.schema import LeadResult
from app.agents.proposal.schema import (
    ProposalGenerationRequest,
    ProposalGenerationResponse,
    ProposalResult,
)
from app.core.config import get_settings
from app.services.ai_agents import analyze_lead, create_outreach_proposal, resolve_lead
from app.services.research_outputs import ResearchOutputService

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/proposals", tags=["Proposal"])


@router.post("/generate")
async def generate_proposal(
    payload: LeadResult | ProposalGenerationRequest,
) -> ProposalGenerationResponse:
    """Generate proposal material grounded in supplied or saved business research.

    When research is omitted, reuse saved research or generate it before the proposal.
    """
    try:
        if isinstance(payload, LeadResult):
            lead = payload
            research = None
            retrieved_context = None
        else:
            lead = resolve_lead(payload.lead, payload.lead_id)
            research = payload.research.model_dump(mode="json") if payload.research else None
            retrieved_context = payload.retrieved_context

        if research is None:
            research_store = ResearchOutputService(get_settings().research_root)
            research = await run_in_threadpool(research_store.load, lead.lead_id)
            if research is None:
                research = await run_in_threadpool(analyze_lead, lead)

        proposal = await run_in_threadpool(
            create_outreach_proposal,
            lead,
            research=research,
            retrieved_context=retrieved_context,
        )
        validated = ProposalResult.model_validate(proposal)
        return ProposalGenerationResponse(
            success=True,
            lead_id=lead.lead_id,
            business_name=lead.discovery.business_name,
            proposal=validated,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except (OSError, UnicodeError):
        raise HTTPException(status_code=503, detail="Saved lead source is unavailable.") from None
    except Exception:
        logger.exception("Outreach proposal agent failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Outreach proposal generation failed.",
        ) from None
