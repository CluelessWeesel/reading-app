import { requireUserId } from "@/lib/auth";
import { getGatewayGraphRows, getGatewayGraphTbrRows, getBookGraphPlacements, getGatewayNodePlacements, getGatewayNodePhotos } from "./gatewayGraph/data";
import { GatewayGraphView } from "./gatewayGraph/GatewayGraphView";
import { getStories } from "./data";
import { StoriesSection } from "./StoriesSection";
import { StoriesTabs } from "./StoriesTabs";

export const dynamic = "force-dynamic";

export default async function StoriesPage() {
  const userId = await requireUserId();
  const [stories, gatewayRows, gatewayTbrRows, bookPlacements, nodePlacements, nodePhotos] = await Promise.all([
    getStories(userId),
    getGatewayGraphRows(userId),
    getGatewayGraphTbrRows(userId),
    getBookGraphPlacements(userId),
    getGatewayNodePlacements(userId),
    getGatewayNodePhotos(userId),
  ]);

  return (
    <div className="min-h-full flex-1 px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <StoriesTabs
          stories={<StoriesSection stories={stories} />}
          graph={
            <GatewayGraphView
              rows={gatewayRows}
              tbrRows={gatewayTbrRows}
              bookPlacements={bookPlacements}
              nodePlacements={nodePlacements}
              nodePhotos={nodePhotos}
            />
          }
        />
      </div>
    </div>
  );
}
