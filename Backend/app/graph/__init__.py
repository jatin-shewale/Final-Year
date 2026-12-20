__all__ = [
    "LeadSutraOrchestrator",
    "WorkflowState",
    "build_leadsutra_graph",
    "get_orchestrator",
]


def __getattr__(name: str):
    if name == "WorkflowState":
        from app.agents.orchestrator.schema import WorkflowState

        return WorkflowState
    if name in {"LeadSutraOrchestrator", "build_leadsutra_graph", "get_orchestrator"}:
        from app.agents.orchestrator import agent

        return getattr(agent, name)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
