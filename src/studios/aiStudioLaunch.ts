export interface AIStudioRepairContext {
  entityId?: string;
  entityName: string;
  error: string;
  code?: string;
}

export interface AIStudioLaunchIntent {
  mode?: 'new' | 'remix' | 'scoped_remix';
  targetEntityId?: string;
  initialIdeaJa?: string;
  repairContext?: AIStudioRepairContext;
}
