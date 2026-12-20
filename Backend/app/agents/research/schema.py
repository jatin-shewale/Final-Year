from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.agents.lead_pipeline.schema import LeadDiscoveryResponse, LeadResult


class SWOTAnalysis(BaseModel):
    strengths: list[str]
    weaknesses: list[str]
    opportunities: list[str]
    threats: list[str]


class ResearchResult(BaseModel):
    business_summary: str
    products_services: list[str]
    target_audience: str
    pain_points: list[str]
    swot: SWOTAnalysis
    ideal_customer_profile: str
    decision_maker_identification: str
    sales_opportunities: list[str]
    provided_facts: list[str]
    reasonable_inferences: list[str]
    missing_information: list[str]


class CompetitorAnalysis(BaseModel):
    """Structured nearby competitor results returned by the research endpoint."""

    lead_id: str
    competitors: list[dict] = Field(default_factory=list)
    radius_meters: int


class LeadAgentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lead: LeadResult | None = None
    lead_id: str | None = Field(default=None, min_length=1, max_length=256)

    @model_validator(mode="after")
    def exactly_one_lead_source(self):
        if (self.lead is None) == (self.lead_id is None):
            raise ValueError("Provide exactly one of lead or lead_id.")
        return self


class LeadDiscoverySelection(LeadDiscoveryResponse):
    """A discovery response, optionally naming which result to research."""

    lead_id: str | None = Field(default=None, min_length=1, max_length=256)
