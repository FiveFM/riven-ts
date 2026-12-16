import { Field, Float, InputType, Int } from "type-graphql";

@InputType()
export class TmdbDiscoveryInput {
  @Field(() => String)
  public sortBy!: string;

  @Field(() => [Int], { nullable: true })
  public genres?: number[] | null;

  @Field(() => [String], { nullable: true })
  public contentRatings?: string[] | null;

  @Field(() => String, { nullable: true })
  public language?: string | null;

  @Field(() => String, { nullable: true })
  public releaseDateFrom?: string | null;

  @Field(() => String, { nullable: true })
  public releaseDateTo?: string | null;

  @Field(() => [Int], { nullable: true })
  public runtime?: number[] | null;

  @Field(() => [Float], { nullable: true })
  public voteAverage?: number[] | null;

  @Field(() => [Int], { nullable: true })
  public voteCount?: number[] | null;
}
